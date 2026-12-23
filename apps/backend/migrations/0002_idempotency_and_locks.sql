CREATE TABLE IF NOT EXISTS idempotency_keys (
    idempotency_key TEXT PRIMARY KEY,
    endpoint TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    response_status INT NOT NULL,
    response_body JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key TEXT NOT NULL UNIQUE,
    site_id UUID NOT NULL REFERENCES sites(id),
    item_id UUID NOT NULL REFERENCES items(id),
    ref_doc_type TEXT NOT NULL,
    ref_doc_id UUID NOT NULL,
    qty_reserved NUMERIC(18,4) NOT NULL CHECK (qty_reserved > 0),
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reservations_site_item ON stock_reservations(site_id, item_id, status);
