use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Serialize;

#[derive(Serialize)]
struct ErrorBody {
    error: String,
    code: &'static str,
}

pub enum AppError {
    BadRequest(String),
    Conflict(String),
    Unprocessable(String),
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code, message) = match self {
            AppError::BadRequest(m) => (StatusCode::BAD_REQUEST, "BAD_REQUEST", m),
            AppError::Conflict(m) => (StatusCode::CONFLICT, "CONFLICT", m),
            AppError::Unprocessable(m) => (StatusCode::UNPROCESSABLE_ENTITY, "STOCK_INSUFFICIENT", m),
            AppError::Internal(m) => (StatusCode::INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", m),
        };
        (status, Json(ErrorBody { error: message, code })).into_response()
    }
}
