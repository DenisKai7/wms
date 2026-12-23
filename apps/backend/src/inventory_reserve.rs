use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    Json,
};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::errors::AppError;

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
}

#[derive(Deserialize)]
pub struct ReserveStockRequest {
    pub site_id: Uuid,
    pub item_id: Uuid,
    pub qty: Decimal,
    pub ref_doc_type: String,
    pub ref_doc_id: Uuid,
    pub actor_id: Uuid,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ReserveStockResponse {
    pub reservation_id: Uuid,
    pub site_id: Uuid,
    pub item_id: Uuid,
    pub reserved_qty: Decimal,
    pub available_after: Decimal,
    pub version: i32,
}

pub async fn reserve_stock(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<ReserveStockRequest>,
) -> Result<(StatusCode, Json<ReserveStockResponse>), AppError> {
    let idem_key = headers
        .get("Idempotency-Key")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| AppError::BadRequest("Missing Idempotency-Key header".into()))?
        .to_string();

    if payload.qty <= Decimal::ZERO {
        return Err(AppError::BadRequest("qty must be greater than 0".into()));
    }

    let mut tx: Transaction<'_, Postgres> = state
        .db
        .begin()
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let existing: Option<(i32, serde_json::Value)> = sqlx::query_as(
        "SELECT response_status, response_body FROM idempotency_keys WHERE idempotency_key = $1",
    )
    .bind(&idem_key)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?;

    if let Some((status, body)) = existing {
        tx.commit().await.ok();
        let parsed: ReserveStockResponse = serde_json::from_value(body)
            .map_err(|e| AppError::Internal(e.to_string()))?;
        let code = StatusCode::from_u16(status as u16).unwrap_or(StatusCode::OK);
        return Ok((code, Json(parsed)));
    }

    let balance_row: Option<(Decimal, Decimal, i32)> = sqlx::query_as(
        r#"
        SELECT on_hand_qty, reserved_qty, version
        FROM inventory_balances
        WHERE site_id = $1 AND item_id = $2
        FOR UPDATE
        "#,
    )
    .bind(payload.site_id)
    .bind(payload.item_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?;

    let (on_hand, reserved, version) = match balance_row {
        Some(row) => row,
        None => return Err(AppError::Unprocessable("Inventory balance not found".into())),
    };

    let available = on_hand - reserved;
    if available < payload.qty {
        return Err(AppError::Unprocessable("Insufficient available stock".into()));
    }

    let new_reserved = reserved + payload.qty;
    let new_version = version + 1;

    let updated = sqlx::query(
        r#"
        UPDATE inventory_balances
        SET reserved_qty = $1, version = $2, updated_at = NOW()
        WHERE site_id = $3 AND item_id = $4 AND version = $5
        "#,
    )
    .bind(new_reserved)
    .bind(new_version)
    .bind(payload.site_id)
    .bind(payload.item_id)
    .bind(version)
    .execute(&mut *tx)
    .await
    .map_err(|e| AppError::Conflict(e.to_string()))?;

    if updated.rows_affected() == 0 {
        return Err(AppError::Conflict("Concurrent balance modification detected".into()));
    }

    let reservation_id = Uuid::new_v4();
    sqlx::query(
        r#"
        INSERT INTO stock_reservations
            (id, idempotency_key, site_id, item_id, ref_doc_type, ref_doc_id, qty_reserved, status, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE', $8)
        "#,
    )
    .bind(reservation_id)
    .bind(&idem_key)
    .bind(payload.site_id)
    .bind(payload.item_id)
    .bind(&payload.ref_doc_type)
    .bind(payload.ref_doc_id)
    .bind(payload.qty)
    .bind(payload.actor_id)
    .execute(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?;

    let movement_id = Uuid::new_v4();
    let reserve_key = format!("reserve:{}", idem_key);
    sqlx::query(
        r#"
        INSERT INTO inventory_movements
            (id, idempotency_key, site_id, item_id, movement_type, qty_delta_base, unit_cost, ref_doc_type, ref_doc_id, actor_id)
        VALUES ($1, $2, $3, $4, 'RESERVE', 0, 0, $5, $6, $7)
        "#,
    )
    .bind(movement_id)
    .bind(reserve_key)
    .bind(payload.site_id)
    .bind(payload.item_id)
    .bind(&payload.ref_doc_type)
    .bind(payload.ref_doc_id)
    .bind(payload.actor_id)
    .execute(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?;

    let response = ReserveStockResponse {
        reservation_id,
        site_id: payload.site_id,
        item_id: payload.item_id,
        reserved_qty: new_reserved,
        available_after: on_hand - new_reserved,
        version: new_version,
    };

    let body_json = serde_json::to_value(&response)
        .map_err(|e| AppError::Internal(e.to_string()))?;

    sqlx::query(
        r#"
        INSERT INTO idempotency_keys (idempotency_key, endpoint, request_hash, response_status, response_body)
        VALUES ($1, '/api/v1/inventory/reserve', '', 201, $2)
        "#,
    )
    .bind(&idem_key)
    .bind(body_json)
    .execute(&mut *tx)
    .await
    .map_err(|e| AppError::Internal(e.to_string()))?;

    tx.commit()
        .await
        .map_err(|e| AppError::Internal(e.to_string()))?;

    Ok((StatusCode::CREATED, Json(response)))
}
