-- ============================================================================
-- DropLocal: Local Development Seed Data
-- ============================================================================

insert into public.pricing_settings (
  id,
  app_name,
  customer_daily_pass_price,
  rider_daily_pass_price,
  free_customer_bookings_per_day,
  pass_validity_mode,
  pricing_mode,
  base_delivery_fare,
  per_km_fare,
  fixed_zone_fare,
  dispatch_timeout_minutes,
  cancellation_window_minutes,
  upi_id,
  upi_payee_name,
  enable_live_payments,
  service_hours_text
) values (
  1,
  'DropLocal',
  10.00,
  19.00,
  1,
  'end_of_day_ist',
  'tbd_by_client',
  0.00,
  0.00,
  0.00,
  10,
  10,
  'CONFIGURE_CLIENT_UPI@upi',
  'Client Business Name (Pending Confirmation)',
  false,
  'Service availability depends on online riders in your area. Official hours pending client confirmation.'
) on conflict (id) do nothing;

insert into public.parcel_sizes (code, label, description, max_weight_note, extra_charge, is_enabled, sort_order) values
  ('small', 'Small', 'Keys, envelopes, documents, mobile chargers, small boxes', 'Up to 2 kg (fits in bag)', 0, true, 1),
  ('medium', 'Medium', 'Standard parcels, clothing bags, small appliances', 'Up to 7 kg', 0, true, 2),
  ('large', 'Large', 'Permitted bulky items (must be safe on a two-wheeler)', 'Up to 15 kg (confirm with rider)', 0, true, 3)
on conflict (code) do nothing;

-- Sample villages / zones around Elamanchili, Anakapalli District, Andhra Pradesh
-- Note: Client must confirm exact final list of service villages.
insert into public.service_areas (name, code, mandal, district, center_lat, center_lng, is_active, sort_order) values
  ('Elamanchili Town', 'ELM-TOWN', 'Elamanchili', 'Anakapalli', 17.5519, 82.8529, true, 1),
  ('Dimili', 'ELM-DIMILI', 'Elamanchili', 'Anakapalli', 17.5300, 82.8780, true, 2),
  ('Kokkirapalli', 'ELM-KOKK', 'Elamanchili', 'Anakapalli', 17.5680, 82.8250, true, 3),
  ('Kothali', 'ELM-KOTH', 'Elamanchili', 'Anakapalli', 17.5150, 82.8420, true, 4),
  ('Pulaparthi', 'ELM-PULA', 'Elamanchili', 'Anakapalli', 17.5750, 82.8700, true, 5),
  ('Regupalem', 'ELM-REGU', 'Elamanchili', 'Anakapalli', 17.5230, 82.8150, true, 6),
  ('S. Rayavaram', 'SRY-MAIN', 'S. Rayavaram', 'Anakapalli', 17.5030, 82.7850, true, 7)
on conflict (code) do nothing;
