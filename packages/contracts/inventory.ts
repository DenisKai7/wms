export interface StockBalanceDTO {
  siteId: string;
  itemId: string;
  onHandQty: string;
  reservedQty: string;
  quarantineQty: string;
  inTransitQty: string;
}

export interface ReserveStockRequestDTO {
  site_id: string;
  item_id: string;
  qty: string;
  ref_doc_type: string;
  ref_doc_id: string;
  actor_id: string;
}

export interface ReserveStockResponseDTO {
  reservation_id: string;
  site_id: string;
  item_id: string;
  reserved_qty: string;
  available_after: string;
  version: number;
}
