ALTER TABLE public.users DISABLE TRIGGER ALL;
INSERT INTO public.users VALUES
	('29d3dbc4-2b97-4d37-80b3-b4595bd61fdf', 'customer@roomsir.test', 'scrypt$16384$C4j6IIE5wxeObfrtbHOJ7w==$gG5ox62H4jq8Xz/2SBSEKMoSHXFnpdG8dFaT2AzvzBY=', 'Demo Customer', NULL, NULL, '2026-12-07 02:24:44.628344+00', 'en', 'EUR', 'system', false, NULL, NULL, '2026-12-07 02:24:44.628344+00', '2026-12-07 02:24:44.628344+00'),
	('f510fae3-4ce7-4688-9417-1b8f87f69a32', 'vendor@roomsir.test', 'scrypt$16384$C4j6IIE5wxeObfrtbHOJ7w==$gG5ox62H4jq8Xz/2SBSEKMoSHXFnpdG8dFaT2AzvzBY=', 'Demo Vendor Owner', NULL, NULL, '2026-12-07 02:24:44.63158+00', 'en', 'EUR', 'system', false, NULL, NULL, '2026-12-07 02:24:44.63158+00', '2026-12-07 02:24:44.63158+00'),
	('7d4708b1-f225-4304-926c-f2a0a58fe1cf', 'admin@roomsir.test', 'scrypt$16384$C4j6IIE5wxeObfrtbHOJ7w==$gG5ox62H4jq8Xz/2SBSEKMoSHXFnpdG8dFaT2AzvzBY=', 'Demo Admin', NULL, NULL, '2026-12-07 02:24:44.633745+00', 'en', 'EUR', 'system', false, NULL, NULL, '2026-12-07 02:24:44.633745+00', '2026-12-07 02:24:44.633745+00');
ALTER TABLE public.users ENABLE TRIGGER ALL;
ALTER TABLE public.analytics_events DISABLE TRIGGER ALL;
ALTER TABLE public.analytics_events ENABLE TRIGGER ALL;
ALTER TABLE public.audit_logs DISABLE TRIGGER ALL;
ALTER TABLE public.audit_logs ENABLE TRIGGER ALL;
ALTER TABLE public.auth_tokens DISABLE TRIGGER ALL;
ALTER TABLE public.auth_tokens ENABLE TRIGGER ALL;
ALTER TABLE public.countries DISABLE TRIGGER ALL;
INSERT INTO public.countries VALUES
	('LV', 'Latvia', 'EUR', 2100, 'Prices include 21% VAT. Renters must be at least 18 years old.', true),
	('PT', 'Portugal', 'EUR', 2300, 'Prices include 23% VAT. Renters must be at least 18 years old.', true),
	('ES', 'Spain', 'EUR', 2100, 'Prices include 21% VAT. Renters must be at least 18 years old.', true);
ALTER TABLE public.countries ENABLE TRIGGER ALL;
ALTER TABLE public.service_areas DISABLE TRIGGER ALL;
INSERT INTO public.service_areas VALUES
	('daf33874-4576-45c8-b0bc-962f2449a1e7', 'LV', 'Riga', 'riga', 'Europe/Riga', 56.9496, 24.1052, 15.00, NULL, true, '2026-12-07 02:24:44.568355+00'),
	('1fff0c12-ccfe-42d8-ae40-466c3af5239a', 'PT', 'Lisbon', 'lisbon', 'Europe/Lisbon', 38.7223, -9.1393, 18.00, NULL, true, '2026-12-07 02:24:44.570508+00'),
	('4bfc44ac-54e2-49d7-82ca-acd828676fd4', 'ES', 'Barcelona', 'barcelona', 'Europe/Madrid', 41.3874, 2.1686, 15.00, NULL, true, '2026-12-07 02:24:44.57152+00');
ALTER TABLE public.service_areas ENABLE TRIGGER ALL;
ALTER TABLE public.campaigns DISABLE TRIGGER ALL;
ALTER TABLE public.campaigns ENABLE TRIGGER ALL;
ALTER TABLE public.carts DISABLE TRIGGER ALL;
ALTER TABLE public.carts ENABLE TRIGGER ALL;
ALTER TABLE public.hotels DISABLE TRIGGER ALL;
INSERT INTO public.hotels VALUES
	('9557e15d-06fd-4f47-8fc8-e2c62f0999e7', 'daf33874-4576-45c8-b0bc-962f2449a1e7', 'Roomsir Demo Hotel Riga', 'demo-hotel-riga', 'hotel', 'Demo street 1, Riga (fictional)', 56.948, 24.11, NULL, true, '2026-12-07', NULL, 'Demo accommodation for development only.', true, '2026-12-07 02:24:44.588829+00'),
	('10a438c9-45f3-47fd-a1a7-35a106c315ad', 'daf33874-4576-45c8-b0bc-962f2449a1e7', 'Demo Old Town Apartments', 'demo-old-town-apartments', 'apartment', 'Demo street 12, Riga (fictional)', 56.947, 24.106, NULL, false, NULL, NULL, 'Demo accommodation for development only.', true, '2026-12-07 02:24:44.590456+00'),
	('f4868f4f-5e67-4886-8f70-19f0e35a0a09', '1fff0c12-ccfe-42d8-ae40-466c3af5239a', 'Demo Riverside Hostel Lisbon', 'demo-riverside-hostel', 'hostel', 'Demo avenue 5, Lisbon (fictional)', 38.708, -9.136, NULL, false, NULL, NULL, 'Demo accommodation for development only.', true, '2026-12-07 02:24:44.591484+00'),
	('c049f078-7476-4d0d-a8c7-bea1119e9dc3', '4bfc44ac-54e2-49d7-82ca-acd828676fd4', 'Demo Beach Resort Barcelona', 'demo-beach-resort', 'resort', 'Demo passeig 3, Barcelona (fictional)', 41.38, 2.19, NULL, false, NULL, NULL, 'Demo accommodation for development only.', true, '2026-12-07 02:24:44.592493+00');
ALTER TABLE public.hotels ENABLE TRIGGER ALL;
ALTER TABLE public.vendor_profiles DISABLE TRIGGER ALL;
INSERT INTO public.vendor_profiles VALUES
	('ec10b6a8-efa6-446e-8c80-21b23d63176f', 'Roomsir Demo Rentals', 'roomsir-demo-rentals', 'Demo vendor (development data)', NULL, NULL, 'company', 'LV', 'Demo street 1, Riga', 'Demo Vendor Owner', 'vendor@roomsir.test', '+371 2000 0000', NULL, 'Demo vendor used for local development. Products and stock are sample data.', NULL, 'approved', '{"fri": {"open": "09:00", "close": "20:00", "closed": false}, "mon": {"open": "09:00", "close": "20:00", "closed": false}, "sat": {"open": "10:00", "close": "18:00", "closed": false}, "sun": {"open": "10:00", "close": "16:00", "closed": true}, "thu": {"open": "09:00", "close": "20:00", "closed": false}, "tue": {"open": "09:00", "close": "20:00", "closed": false}, "wed": {"open": "09:00", "close": "20:00", "closed": false}}', '{own_delivery,hotel_front_desk}', 'Delivered to your room or the front desk between 09:00 and 20:00 on the start date.', 'Collected from your room or the front desk on the end date — we message you to agree a time.', 1500, false, NULL, false, false, false, '2026-12-07 02:24:44.635653+00', '2026-12-07 02:24:44.635653+00', NULL, true, 'f510fae3-4ce7-4688-9417-1b8f87f69a32', '2026-12-07 02:24:44.635653+00', '2026-12-07 02:24:44.635653+00');
ALTER TABLE public.vendor_profiles ENABLE TRIGGER ALL;
ALTER TABLE public.inventory_locations DISABLE TRIGGER ALL;
INSERT INTO public.inventory_locations VALUES
	('e4b08858-8433-4ed9-bc7d-b9ca9986c10b', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'Riga demo warehouse', 'warehouse', NULL, 'daf33874-4576-45c8-b0bc-962f2449a1e7', 'Demo street 1, Riga', '2026-12-07 02:24:44.63957+00');
ALTER TABLE public.inventory_locations ENABLE TRIGGER ALL;
ALTER TABLE public.products DISABLE TRIGGER ALL;
INSERT INTO public.products VALUES
	('560bd985-e60d-4695-bebb-9b535f569332', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'nintendo-switch-oled-with-two-controllers', 'Nintendo Switch OLED with two controllers', 'Handheld and TV console with two Joy-Con controllers, dock, HDMI cable and charger. Ideal for rainy days in the hotel room or entertaining the kids.', '[{"label": "Includes", "value": "Console, dock, 2 Joy-Con, charger, HDMI"}, {"label": "Storage", "value": "64 GB"}, {"label": "Games", "value": "Bring your own account or ask the vendor"}]', 'like_new', 'active', 'EUR', 1400, 1800, 1100, 6900, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 10000, 500, 4, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{family,nights-in}', false, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', true, '2026-12-07 02:24:44.641037+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:44.641037+00', '2026-12-07 02:24:44.641037+00'),
	('aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'portable-4k-mini-projector', 'Portable 4K mini projector', 'Compact projector that turns any hotel wall into a cinema. Built-in speaker, HDMI and USB-C input, plus a tripod.', '[{"label": "Brightness", "value": "600 ANSI lumens"}, {"label": "Inputs", "value": "HDMI, USB-C, Wi-Fi casting"}, {"label": "Includes", "value": "Tripod, remote, cables"}]', 'very_good', 'active', 'EUR', 1600, 2000, 1200, NULL, NULL, '[]', 12000, 500, 3, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{movie-night}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', true, '2026-12-06 19:24:45.243799+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:45.243799+00', '2026-12-07 02:24:45.243799+00'),
	('daef66b9-7f9a-45df-b744-192aae5877cd', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'bluetooth-party-speaker', 'Bluetooth party speaker', 'Waterproof (IP67) speaker with 20 hours of battery life. Great for beach days and terrace evenings.', '[{"label": "Battery", "value": "Up to 20 h"}, {"label": "Rating", "value": "IP67 waterproof"}]', 'very_good', 'active', 'EUR', 900, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 5000, 300, 5, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{beach,waterproof}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', true, '2026-12-06 12:24:45.706497+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:45.706497+00', '2026-12-07 02:24:45.706497+00'),
	('ecdb065c-16ce-4d32-a9f3-477ffd590210', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'macbook-air-13-m2', 'MacBook Air 13" (M2)', 'Lightweight laptop for remote work, wiped and reset between rentals. Comes with a USB-C charger and a protective sleeve.', '[{"label": "Chip", "value": "Apple M2"}, {"label": "Memory", "value": "8 GB"}, {"label": "Storage", "value": "256 GB"}, {"label": "Keyboard", "value": "English (international)"}]', 'like_new', 'active', 'EUR', 2500, 3000, 2000, 12000, NULL, '[]', 30000, 500, 3, 2, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{remote-work}', false, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', true, '2026-12-06 05:24:46.184781+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:46.184781+00', '2026-12-07 02:24:46.184781+00'),
	('0a0b3705-8408-4384-839a-64a6a8713696', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', '27-4k-usb-c-monitor', '27" 4K USB-C monitor', 'Turn a desk into a proper workstation. Single-cable USB-C connection with power delivery for most laptops.', '[{"label": "Resolution", "value": "3840 × 2160"}, {"label": "Connection", "value": "USB-C (65 W), HDMI"}, {"label": "Stand", "value": "Height adjustable"}]', 'very_good', 'active', 'EUR', 1200, NULL, NULL, 5500, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 10000, 700, 4, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{remote-work}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-05 22:24:46.641797+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:46.641797+00', '2026-12-07 02:24:46.641797+00'),
	('4038f896-2f84-41c8-b6bd-5e376a8019dd', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'ipad-10th-gen-with-kids-case', 'iPad 10th gen with kids case', 'Tablet in a shock-proof kids case, with parental controls enabled and a selection of free offline apps.', '[{"label": "Storage", "value": "64 GB"}, {"label": "Case", "value": "Shock-proof, handle stand"}]', 'very_good', 'active', 'EUR', 1100, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 8000, 400, 4, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{family}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-05 15:24:47.103673+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:47.103673+00', '2026-12-07 02:24:47.103673+00'),
	('48b84e95-748b-488e-babb-f4a638a2c354', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'sony-alpha-mirrorless-camera-kit', 'Sony Alpha mirrorless camera kit', 'Full mirrorless kit for capturing your trip: body, 28-70 mm zoom lens, two batteries, charger and a 128 GB card.', '[{"label": "Sensor", "value": "Full frame, 24 MP"}, {"label": "Lens", "value": "28–70 mm"}, {"label": "Includes", "value": "2 batteries, 128 GB card, strap"}]', 'like_new', 'active', 'EUR', 3500, 4000, 2800, 17000, NULL, '[]', 50000, 500, 2, 2, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{travel}', false, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-05 08:24:47.556218+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:47.556218+00', '2026-12-07 02:24:47.556218+00'),
	('d890b3f5-749d-4e79-bc16-60640abc4d15', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'action-camera-with-mounts', 'Action camera with mounts', 'Waterproof action camera with chest, helmet and handlebar mounts plus a floating grip.', '[{"label": "Video", "value": "5.3K / 60 fps"}, {"label": "Waterproof", "value": "10 m without housing"}]', 'very_good', 'active', 'EUR', 1500, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 15000, 300, 4, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{adventure,waterproof}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-05 01:24:47.994063+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:47.994063+00', '2026-12-07 02:24:47.994063+00'),
	('4d3ef20e-92ee-482d-ba9b-88b89771427a', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'compact-travel-stroller', 'Compact travel stroller', 'One-hand fold stroller suitable from 6 months, with sun canopy and rain cover. Cleaned and inspected after every rental.', '[{"label": "Weight", "value": "6.5 kg"}, {"label": "Age", "value": "6 months – 4 years"}, {"label": "Includes", "value": "Rain cover, cup holder"}]', 'very_good', 'active', 'EUR', 1000, NULL, NULL, 4500, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 5000, 0, 6, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{family}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-04 18:24:48.446797+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:48.446797+00', '2026-12-07 02:24:48.446797+00'),
	('47dfc978-744b-42ba-b1b8-e4b5a25cd488', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'travel-cot-with-mattress', 'Travel cot with mattress', 'Foldable travel cot with a comfortable mattress and fresh fitted sheet. We set it up for you on delivery if you like.', '[{"label": "Age", "value": "0 – 3 years"}, {"label": "Includes", "value": "Mattress, fitted sheet"}]', 'good', 'active', 'EUR', 800, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 0, 300, 5, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{family}', false, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-04 11:24:48.917354+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:48.917354+00', '2026-12-07 02:24:48.917354+00'),
	('19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'city-e-bike', 'City e-bike', 'Comfortable e-bike with up to 80 km range, front basket and lock. Helmet included in two sizes.', '[{"label": "Range", "value": "Up to 80 km"}, {"label": "Includes", "value": "Helmet, lock, phone mount"}]', 'very_good', 'active', 'EUR', 2800, 3200, 2200, 13000, NULL, '[]', 25000, 800, 3, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{city}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-04 04:24:49.369024+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:49.369024+00', '2026-12-07 02:24:49.369024+00'),
	('83eb4c80-a5a3-42d8-8ef5-19eb7865a759', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'yoga-home-workout-set', 'Yoga & home workout set', 'Thick yoga mat, resistance bands, a pair of adjustable dumbbells and a foam roller — everything for a workout in your room.', '[{"label": "Dumbbells", "value": "2 × 2–10 kg adjustable"}, {"label": "Mat", "value": "6 mm, non-slip"}]', 'very_good', 'active', 'EUR', 600, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 0, 300, 6, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{wellness}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-03 21:24:49.820205+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:49.820205+00', '2026-12-07 02:24:49.820205+00'),
	('bf97ec4f-16fe-4ed9-ab73-3568ebac6388', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'universal-travel-adapter-power-bank-kit', 'Universal travel adapter & power bank kit', 'Worldwide adapter with USB-C fast charging plus a 20,000 mAh power bank and cables.', '[{"label": "Adapter", "value": "EU/UK/US/AU, 4 USB ports"}, {"label": "Power bank", "value": "20,000 mAh, 65 W"}]', 'very_good', 'active', 'EUR', 400, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 0, 0, 10, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{essentials}', false, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-03 14:24:50.261692+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:50.261692+00', '2026-12-07 02:24:50.261692+00'),
	('f8a160f8-591a-476e-ad94-16d7acafdf37', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'beach-day-kit', 'Beach day kit', 'Beach umbrella, two folding chairs, a cooler bag and two large towels — delivered to your door.', '[{"label": "Includes", "value": "Umbrella, 2 chairs, cooler, 2 towels"}]', 'good', 'active', 'EUR', 1200, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 3000, 400, 5, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{beach,summer}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-03 07:24:50.695903+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:50.695903+00', '2026-12-07 02:24:50.695903+00'),
	('03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'professional-hair-dryer-styler', 'Professional hair dryer & styler', 'Salon-grade dryer with styling attachments. Sanitised between every rental.', '[{"label": "Attachments", "value": "Diffuser, concentrator, round brush"}]', 'like_new', 'active', 'EUR', 700, NULL, NULL, NULL, NULL, '[{"percentBps": 500, "minQuantity": 2}]', 5000, 300, 4, 1, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{beauty}', true, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-03 00:24:51.134824+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:51.134824+00', '2026-12-07 02:24:51.134824+00'),
	('7dd07fe5-9352-4772-8694-f81f71e134f1', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'espresso-machine-with-grinder', 'Espresso machine with grinder', 'Compact espresso machine with a burr grinder and a bag of locally roasted beans. Perfect for apartment stays.', '[{"label": "Includes", "value": "Grinder, milk jug, 250 g local beans"}, {"label": "Minimum rental", "value": "3 days"}]', 'very_good', 'active', 'EUR', 1300, NULL, NULL, 6000, NULL, '[]', 10000, 500, 3, 3, 60, 1, 'Handle with care and keep the item inside your accommodation unless it is designed for outdoor use. Report any damage straight away.', 'Pack the item with all accessories in the bag it came in and leave it in your room or at the front desk at the agreed collection time.', '{apartment,long-stay}', false, 'e4b08858-8433-4ed9-bc7d-b9ca9986c10b', false, '2026-12-02 17:24:51.572016+00', NULL, 0, 0, 0, DEFAULT, '2026-12-07 02:24:51.572016+00', '2026-12-07 02:24:51.572016+00');
ALTER TABLE public.products ENABLE TRIGGER ALL;
ALTER TABLE public.cart_items DISABLE TRIGGER ALL;
ALTER TABLE public.cart_items ENABLE TRIGGER ALL;
ALTER TABLE public.categories DISABLE TRIGGER ALL;
INSERT INTO public.categories VALUES
	('589bf273-9769-4a87-ad01-2c7dc221d4ec', NULL, 'technology', 'Technology & electronics', 'Laptops, tablets, chargers and screens for work on the road.', NULL, 'laptop', 0, true, '2026-12-07 02:24:44.576827+00'),
	('497d48e0-e2ca-4646-b5b7-72ea944781f3', NULL, 'gaming', 'Gaming & entertainment', 'Consoles, projectors and speakers for nights in.', NULL, 'gamepad-2', 1, true, '2026-12-07 02:24:44.578065+00'),
	('84fce6c5-cdfc-48d5-8cfa-07db711f05ee', NULL, 'sports', 'Sports & fitness', 'Bikes, yoga gear and equipment to stay active.', NULL, 'bike', 2, true, '2026-12-07 02:24:44.579078+00'),
	('4397069d-c3b2-4310-8a54-030973b0ce3e', NULL, 'photography', 'Photography & cameras', 'Cameras, lenses and action cams for your trip.', NULL, 'camera', 3, true, '2026-12-07 02:24:44.581178+00'),
	('06859cd8-74e1-483a-9096-5cd28730e999', NULL, 'baby-family', 'Baby & family', 'Strollers, cots and car seats so families pack less.', NULL, 'baby', 4, true, '2026-12-07 02:24:44.581889+00'),
	('60efadf5-2cbe-416c-a62e-c06ba2bd8156', NULL, 'travel-essentials', 'Travel essentials', 'Adapters, power banks and the things you forgot.', NULL, 'plug', 5, true, '2026-12-07 02:24:44.582609+00'),
	('782c99df-d9b8-4b8d-9bb5-81153fe7498c', NULL, 'outdoor', 'Outdoor equipment', 'Beach, hiking and picnic gear.', NULL, 'tent', 6, true, '2026-12-07 02:24:44.583305+00'),
	('1b65dc12-d497-444a-9fb0-8d1f73659389', NULL, 'beauty-care', 'Beauty & personal care', 'Hair tools and grooming essentials.', NULL, 'sparkles', 7, true, '2026-12-07 02:24:44.583774+00'),
	('130c850f-9926-4e85-b732-ce5c63b59028', NULL, 'lifestyle', 'Lifestyle accessories', 'Little luxuries that make a stay feel like home.', NULL, 'coffee', 8, true, '2026-12-07 02:24:44.584074+00'),
	('44a2caef-13d5-4d8c-a95d-8c9acd654fb5', NULL, 'everyday', 'Everyday necessities', 'Practical items for longer stays.', NULL, 'shopping-basket', 9, true, '2026-12-07 02:24:44.58434+00'),
	('65e29827-ba16-4e7c-adbb-e5054ecc5f8a', NULL, 'other', 'Other rentals', 'Everything else our vendors offer.', NULL, 'package', 10, true, '2026-12-07 02:24:44.584609+00');
ALTER TABLE public.categories ENABLE TRIGGER ALL;
ALTER TABLE public.collections DISABLE TRIGGER ALL;
ALTER TABLE public.collections ENABLE TRIGGER ALL;
ALTER TABLE public.collection_products DISABLE TRIGGER ALL;
ALTER TABLE public.collection_products ENABLE TRIGGER ALL;
ALTER TABLE public.orders DISABLE TRIGGER ALL;
ALTER TABLE public.orders ENABLE TRIGGER ALL;
ALTER TABLE public.fulfillments DISABLE TRIGGER ALL;
ALTER TABLE public.fulfillments ENABLE TRIGGER ALL;
ALTER TABLE public.commissions DISABLE TRIGGER ALL;
ALTER TABLE public.commissions ENABLE TRIGGER ALL;
ALTER TABLE public.consent_records DISABLE TRIGGER ALL;
ALTER TABLE public.consent_records ENABLE TRIGGER ALL;
ALTER TABLE public.deliveries DISABLE TRIGGER ALL;
ALTER TABLE public.deliveries ENABLE TRIGGER ALL;
ALTER TABLE public.discount_codes DISABLE TRIGGER ALL;
INSERT INTO public.discount_codes VALUES
	('37fec0a0-ea2c-4757-b83c-ad6b2f52717c', 'DEMO10', 'percent', 1000, 'EUR', 2000, NULL, NULL, NULL, NULL, 0, NULL, true, 'Development promo code', '2026-12-07 02:24:44.593056+00');
ALTER TABLE public.discount_codes ENABLE TRIGGER ALL;
ALTER TABLE public.support_tickets DISABLE TRIGGER ALL;
ALTER TABLE public.support_tickets ENABLE TRIGGER ALL;
ALTER TABLE public.disputes DISABLE TRIGGER ALL;
ALTER TABLE public.disputes ENABLE TRIGGER ALL;
ALTER TABLE public.favorites DISABLE TRIGGER ALL;
ALTER TABLE public.favorites ENABLE TRIGGER ALL;
ALTER TABLE public.files DISABLE TRIGGER ALL;
INSERT INTO public.files VALUES
	('791cd4c3-0eee-42b7-8c7e-d4b7439eac47', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/qurmEuMD5XbA8BOM-800.webp', 'image/webp', 95071, 1200, 1200, '{"400": "public/2026-12/qurmEuMD5XbA8BOM-400.webp", "800": "public/2026-12/qurmEuMD5XbA8BOM-800.webp", "1600": "public/2026-12/qurmEuMD5XbA8BOM-1600.webp"}', false, '2026-12-07 02:24:44.927881+00'),
	('e6b62b8f-3e88-4463-af4b-56b63934f82a', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/B2A-1PGRKTF3_ioA-800.webp', 'image/webp', 91530, 1200, 1200, '{"400": "public/2026-12/B2A-1PGRKTF3_ioA-400.webp", "800": "public/2026-12/B2A-1PGRKTF3_ioA-800.webp", "1600": "public/2026-12/B2A-1PGRKTF3_ioA-1600.webp"}', false, '2026-12-07 02:24:45.241676+00'),
	('c5480ee6-90c4-4365-80ee-3e8e78e3bf91', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/uSDFp5U7sSbpIlZH-800.webp', 'image/webp', 94823, 1200, 1200, '{"400": "public/2026-12/uSDFp5U7sSbpIlZH-400.webp", "800": "public/2026-12/uSDFp5U7sSbpIlZH-800.webp", "1600": "public/2026-12/uSDFp5U7sSbpIlZH-1600.webp"}', false, '2026-12-07 02:24:45.48372+00'),
	('f6d00e5d-0dbd-481a-9308-36f06eb22aba', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/aekl_iFyKGpBRffo-800.webp', 'image/webp', 82690, 1200, 1200, '{"400": "public/2026-12/aekl_iFyKGpBRffo-400.webp", "800": "public/2026-12/aekl_iFyKGpBRffo-800.webp", "1600": "public/2026-12/aekl_iFyKGpBRffo-1600.webp"}', false, '2026-12-07 02:24:45.704651+00'),
	('9b2ccdfb-f4b4-4f34-b2c6-b99ad7f51e98', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/5_sESFzb2Eo8Tj5a-800.webp', 'image/webp', 90251, 1200, 1200, '{"400": "public/2026-12/5_sESFzb2Eo8Tj5a-400.webp", "800": "public/2026-12/5_sESFzb2Eo8Tj5a-800.webp", "1600": "public/2026-12/5_sESFzb2Eo8Tj5a-1600.webp"}', false, '2026-12-07 02:24:45.942197+00'),
	('461dd8a2-d4c7-4dcb-b462-05b202403d75', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/KBhjcoqX8vRgQ43p-800.webp', 'image/webp', 90033, 1200, 1200, '{"400": "public/2026-12/KBhjcoqX8vRgQ43p-400.webp", "800": "public/2026-12/KBhjcoqX8vRgQ43p-800.webp", "1600": "public/2026-12/KBhjcoqX8vRgQ43p-1600.webp"}', false, '2026-12-07 02:24:46.182651+00'),
	('c3c59223-f095-471d-a6fb-bd774c84ee43', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/lg1A6t8wFw471T8q-800.webp', 'image/webp', 88828, 1200, 1200, '{"400": "public/2026-12/lg1A6t8wFw471T8q-400.webp", "800": "public/2026-12/lg1A6t8wFw471T8q-800.webp", "1600": "public/2026-12/lg1A6t8wFw471T8q-1600.webp"}', false, '2026-12-07 02:24:46.41516+00'),
	('c8885dde-8155-428d-8b4c-0af3c6c4ea34', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/TIQZ6MyGCiSpZpOO-800.webp', 'image/webp', 84360, 1200, 1200, '{"400": "public/2026-12/TIQZ6MyGCiSpZpOO-400.webp", "800": "public/2026-12/TIQZ6MyGCiSpZpOO-800.webp", "1600": "public/2026-12/TIQZ6MyGCiSpZpOO-1600.webp"}', false, '2026-12-07 02:24:46.638633+00'),
	('e4bb7284-e010-4b15-a1f4-04ff8bc436f0', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/CzynoGWBUMuO6Rir-800.webp', 'image/webp', 88509, 1200, 1200, '{"400": "public/2026-12/CzynoGWBUMuO6Rir-400.webp", "800": "public/2026-12/CzynoGWBUMuO6Rir-800.webp", "1600": "public/2026-12/CzynoGWBUMuO6Rir-1600.webp"}', false, '2026-12-07 02:24:46.87801+00'),
	('45bae339-a490-4a20-b550-b467ab82013a', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/adM4LBfSajppZkx_-800.webp', 'image/webp', 81947, 1200, 1200, '{"400": "public/2026-12/adM4LBfSajppZkx_-400.webp", "800": "public/2026-12/adM4LBfSajppZkx_-800.webp", "1600": "public/2026-12/adM4LBfSajppZkx_-1600.webp"}', false, '2026-12-07 02:24:47.10206+00'),
	('c1e64ab7-a30b-47ac-9d33-4422621a8f80', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/j5ubR1Rr9-LLha6r-800.webp', 'image/webp', 87404, 1200, 1200, '{"400": "public/2026-12/j5ubR1Rr9-LLha6r-400.webp", "800": "public/2026-12/j5ubR1Rr9-LLha6r-800.webp", "1600": "public/2026-12/j5ubR1Rr9-LLha6r-1600.webp"}', false, '2026-12-07 02:24:47.343055+00'),
	('9902b489-94d2-4276-80c0-99b9ba583069', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/PkiGmVbMptbrEr7d-800.webp', 'image/webp', 85134, 1200, 1200, '{"400": "public/2026-12/PkiGmVbMptbrEr7d-400.webp", "800": "public/2026-12/PkiGmVbMptbrEr7d-800.webp", "1600": "public/2026-12/PkiGmVbMptbrEr7d-1600.webp"}', false, '2026-12-07 02:24:47.553335+00'),
	('93c23f74-9b4b-4f1f-9ff3-dc02c0eeac97', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/xAJ0AYOYcvd3DKmv-800.webp', 'image/webp', 94020, 1200, 1200, '{"400": "public/2026-12/xAJ0AYOYcvd3DKmv-400.webp", "800": "public/2026-12/xAJ0AYOYcvd3DKmv-800.webp", "1600": "public/2026-12/xAJ0AYOYcvd3DKmv-1600.webp"}', false, '2026-12-07 02:24:47.779484+00'),
	('5451136b-ea82-4924-8b52-b082fe2e56c3', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/nov6fHu0GAgVpMFg-800.webp', 'image/webp', 82711, 1200, 1200, '{"400": "public/2026-12/nov6fHu0GAgVpMFg-400.webp", "800": "public/2026-12/nov6fHu0GAgVpMFg-800.webp", "1600": "public/2026-12/nov6fHu0GAgVpMFg-1600.webp"}', false, '2026-12-07 02:24:47.99223+00'),
	('adfc8daa-2f95-4387-9a42-fb6f9171c9c2', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/9AWogLHUu6-n8HFt-800.webp', 'image/webp', 85947, 1200, 1200, '{"400": "public/2026-12/9AWogLHUu6-n8HFt-400.webp", "800": "public/2026-12/9AWogLHUu6-n8HFt-800.webp", "1600": "public/2026-12/9AWogLHUu6-n8HFt-1600.webp"}', false, '2026-12-07 02:24:48.215888+00'),
	('56dc07a9-59cc-41a1-99ca-9494b79a7277', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/sHRRzT0YJ8H75r-a-800.webp', 'image/webp', 86569, 1200, 1200, '{"400": "public/2026-12/sHRRzT0YJ8H75r-a-400.webp", "800": "public/2026-12/sHRRzT0YJ8H75r-a-800.webp", "1600": "public/2026-12/sHRRzT0YJ8H75r-a-1600.webp"}', false, '2026-12-07 02:24:48.444601+00'),
	('62dad0c6-b27e-415f-bd21-78211d5dc25c', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/nSt2Cmf_CSJA-ccl-800.webp', 'image/webp', 100988, 1200, 1200, '{"400": "public/2026-12/nSt2Cmf_CSJA-ccl-400.webp", "800": "public/2026-12/nSt2Cmf_CSJA-ccl-800.webp", "1600": "public/2026-12/nSt2Cmf_CSJA-ccl-1600.webp"}', false, '2026-12-07 02:24:48.692876+00'),
	('9b8260a6-bd33-462c-a78f-accdbb1ffe4b', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/qMc6bHjUIC2t3jX3-800.webp', 'image/webp', 94184, 1200, 1200, '{"400": "public/2026-12/qMc6bHjUIC2t3jX3-400.webp", "800": "public/2026-12/qMc6bHjUIC2t3jX3-800.webp", "1600": "public/2026-12/qMc6bHjUIC2t3jX3-1600.webp"}', false, '2026-12-07 02:24:48.915399+00'),
	('b4f2b625-6545-4618-b9b2-6ceb74f2306e', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/mI9_xfKWxS_2E0Xr-800.webp', 'image/webp', 86748, 1200, 1200, '{"400": "public/2026-12/mI9_xfKWxS_2E0Xr-400.webp", "800": "public/2026-12/mI9_xfKWxS_2E0Xr-800.webp", "1600": "public/2026-12/mI9_xfKWxS_2E0Xr-1600.webp"}', false, '2026-12-07 02:24:49.14437+00'),
	('b8c49f9e-22c5-49d6-ad2c-bf80ccb85048', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/nLrR-_eWYW8jYTzz-800.webp', 'image/webp', 80586, 1200, 1200, '{"400": "public/2026-12/nLrR-_eWYW8jYTzz-400.webp", "800": "public/2026-12/nLrR-_eWYW8jYTzz-800.webp", "1600": "public/2026-12/nLrR-_eWYW8jYTzz-1600.webp"}', false, '2026-12-07 02:24:49.367565+00'),
	('397d90fc-50a8-4199-a24f-359524f92053', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/ZgaZ-U62_8GajzkL-800.webp', 'image/webp', 95063, 1200, 1200, '{"400": "public/2026-12/ZgaZ-U62_8GajzkL-400.webp", "800": "public/2026-12/ZgaZ-U62_8GajzkL-800.webp", "1600": "public/2026-12/ZgaZ-U62_8GajzkL-1600.webp"}', false, '2026-12-07 02:24:49.58881+00'),
	('fe856023-5c97-4b56-88fe-4c1518ccf036', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/jN-VZ2Vbplsliez8-800.webp', 'image/webp', 92169, 1200, 1200, '{"400": "public/2026-12/jN-VZ2Vbplsliez8-400.webp", "800": "public/2026-12/jN-VZ2Vbplsliez8-800.webp", "1600": "public/2026-12/jN-VZ2Vbplsliez8-1600.webp"}', false, '2026-12-07 02:24:49.818573+00'),
	('5b2ade74-0995-46cc-8bed-25b4752cb183', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/gO17-z0nBEJ0Q7aH-800.webp', 'image/webp', 100124, 1200, 1200, '{"400": "public/2026-12/gO17-z0nBEJ0Q7aH-400.webp", "800": "public/2026-12/gO17-z0nBEJ0Q7aH-800.webp", "1600": "public/2026-12/gO17-z0nBEJ0Q7aH-1600.webp"}', false, '2026-12-07 02:24:50.039759+00'),
	('3bd3b9d7-22c1-4a3b-be8f-8177649a519b', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/Uph8t_PcyVStukXx-800.webp', 'image/webp', 86879, 1200, 1200, '{"400": "public/2026-12/Uph8t_PcyVStukXx-400.webp", "800": "public/2026-12/Uph8t_PcyVStukXx-800.webp", "1600": "public/2026-12/Uph8t_PcyVStukXx-1600.webp"}', false, '2026-12-07 02:24:50.260197+00'),
	('bd3d2a87-871c-4294-b7c5-ec71d7ec408a', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/PmpM2w-u9r_qOvdm-800.webp', 'image/webp', 84236, 1200, 1200, '{"400": "public/2026-12/PmpM2w-u9r_qOvdm-400.webp", "800": "public/2026-12/PmpM2w-u9r_qOvdm-800.webp", "1600": "public/2026-12/PmpM2w-u9r_qOvdm-1600.webp"}', false, '2026-12-07 02:24:50.479576+00'),
	('88e385a2-f122-4130-9961-4ab0a088211a', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/sXT0LXixyFYg4J3k-800.webp', 'image/webp', 85304, 1200, 1200, '{"400": "public/2026-12/sXT0LXixyFYg4J3k-400.webp", "800": "public/2026-12/sXT0LXixyFYg4J3k-800.webp", "1600": "public/2026-12/sXT0LXixyFYg4J3k-1600.webp"}', false, '2026-12-07 02:24:50.694255+00'),
	('da299ce7-456a-4bd8-a8eb-e5c3d60c095d', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/l17N5FuttFfZ7k1q-800.webp', 'image/webp', 94252, 1200, 1200, '{"400": "public/2026-12/l17N5FuttFfZ7k1q-400.webp", "800": "public/2026-12/l17N5FuttFfZ7k1q-800.webp", "1600": "public/2026-12/l17N5FuttFfZ7k1q-1600.webp"}', false, '2026-12-07 02:24:50.918468+00'),
	('62604bb2-8213-4363-8f96-eb964be196c1', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/GR7SZXuV-7RIytLR-800.webp', 'image/webp', 88494, 1200, 1200, '{"400": "public/2026-12/GR7SZXuV-7RIytLR-400.webp", "800": "public/2026-12/GR7SZXuV-7RIytLR-800.webp", "1600": "public/2026-12/GR7SZXuV-7RIytLR-1600.webp"}', false, '2026-12-07 02:24:51.133238+00'),
	('bf99c8a5-9232-4993-878b-f563a582eae8', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/ydgkIOT7XU07eIC2-800.webp', 'image/webp', 91705, 1200, 1200, '{"400": "public/2026-12/ydgkIOT7XU07eIC2-400.webp", "800": "public/2026-12/ydgkIOT7XU07eIC2-800.webp", "1600": "public/2026-12/ydgkIOT7XU07eIC2-1600.webp"}', false, '2026-12-07 02:24:51.351848+00'),
	('d1bead3a-64db-4374-821e-55e184947491', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/SUXeBEu6F7t80VxH-800.webp', 'image/webp', 84321, 1200, 1200, '{"400": "public/2026-12/SUXeBEu6F7t80VxH-400.webp", "800": "public/2026-12/SUXeBEu6F7t80VxH-800.webp", "1600": "public/2026-12/SUXeBEu6F7t80VxH-1600.webp"}', false, '2026-12-07 02:24:51.570243+00'),
	('d9707099-7456-414f-bbcf-8f614db054dc', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/ou4nZWSJQN3yhwgC-800.webp', 'image/webp', 91025, 1200, 1200, '{"400": "public/2026-12/ou4nZWSJQN3yhwgC-400.webp", "800": "public/2026-12/ou4nZWSJQN3yhwgC-800.webp", "1600": "public/2026-12/ou4nZWSJQN3yhwgC-1600.webp"}', false, '2026-12-07 02:24:51.804394+00'),
	('5c2556cd-30ad-4de8-a47d-8b88a81b2b51', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'ec10b6a8-efa6-446e-8c80-21b23d63176f', 'product_image', 'public/2026-12/6WFMiIjtMVbfLGcm-800.webp', 'image/webp', 88440, 1200, 1200, '{"400": "public/2026-12/6WFMiIjtMVbfLGcm-400.webp", "800": "public/2026-12/6WFMiIjtMVbfLGcm-800.webp", "1600": "public/2026-12/6WFMiIjtMVbfLGcm-1600.webp"}', false, '2026-12-07 02:24:52.028882+00');
ALTER TABLE public.files ENABLE TRIGGER ALL;
ALTER TABLE public.inventory_blocks DISABLE TRIGGER ALL;
ALTER TABLE public.inventory_blocks ENABLE TRIGGER ALL;
ALTER TABLE public.inventory_reservations DISABLE TRIGGER ALL;
ALTER TABLE public.inventory_reservations ENABLE TRIGGER ALL;
ALTER TABLE public.legal_documents DISABLE TRIGGER ALL;
INSERT INTO public.legal_documents VALUES
	('terms', 'Terms and conditions', '2026-12-draft', '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.
## 1. About Roomsir
Roomsir operates an online marketplace where independent vendors offer items for short-term rental to travellers. The rental contract for each item is between you and the vendor; Roomsir provides the platform and processes payments on the vendor''s behalf.
## 2. Accounts
You may browse without an account. You are responsible for the accuracy of the information you provide and for activity on your account.
## 3. Bookings and payment
A booking is confirmed only after your payment has been verified by our payment provider. Prices shown at checkout include applicable VAT unless stated otherwise. Refundable security deposits are shown separately.
## 4. Use of rented items
Use items with reasonable care, for their intended purpose, and only at or near the delivery location unless designed for outdoor use.
## 5. Liability
Nothing in these terms limits liability that cannot be limited by law, including your statutory rights as a consumer.
## 6. Contact
Questions? Contact Roomsir support from your account.', false, '2026-12-07 02:24:44.584883+00'),
	('privacy', 'Privacy policy', '2026-12-draft', '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.
## What we collect
Account details (name, email, phone), delivery details for your rentals, order and payment records (we never store full card numbers — payments are processed by Stripe), and — only with your consent — anonymous usage analytics.
## Why
To provide rentals, deliver and collect items, process payments and refunds, prevent fraud, meet legal obligations (e.g. bookkeeping) and, if you opt in, to send marketing emails.
## Sharing
Vendors receive the information needed to fulfil your rental (name, phone, delivery location, room number). Payment data is processed by Stripe.
## Retention
Financial records are kept for the period required by law. When you delete your account, personal data is erased or pseudonymised except where retention is legally required.
## Your rights
Under the GDPR you can access, export, correct and delete your data, and object to or restrict processing. You can export your data and delete your account in Account → Privacy.', false, '2026-12-07 02:24:44.585363+00'),
	('rental-agreement', 'Rental agreement', '2026-12-draft', '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.
## Rental period
Rental dates are inclusive: the start date (delivery day) and the end date (collection day) both count as rental days.
## Condition and care
Items are delivered clean and in working order. Report any problem within 24 hours of delivery through your rental page.
## Damage, loss and deposit
Where a refundable deposit applies, it is returned after the item is collected in the condition it was delivered (normal wear excepted). If an item is damaged or missing, the vendor may open a claim; Roomsir reviews claims before any deduction.
## Extensions
You can request to extend a rental. Extensions depend on availability and vendor approval and are charged at the item''s rental rates.', false, '2026-12-07 02:24:44.585702+00'),
	('cancellation', 'Cancellation and refund policy', '2026-12-draft', '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.
- **Free cancellation** up to 48 hours before the rental start date, for items not yet out for delivery. You receive a full refund, including the deposit.
- **Vendor rejection or no confirmation:** if a vendor declines your booking, or does not confirm it before the start date, that part of the order is cancelled and refunded in full automatically.
- **Later cancellations:** contact support; refunds are assessed case by case.
- Refunds go back to the original payment method and typically appear within 5–10 business days.
The 14-day EU right of withdrawal does not apply to rental services provided for a specific date or period (Directive 2011/83/EU, Art. 16(l)).', false, '2026-12-07 02:24:44.586357+00'),
	('delivery-returns', 'Delivery and return policy', '2026-12-draft', '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.
## Delivery
Items are delivered to your accommodation (room or front desk) or another supported address within the vendor''s delivery area on the start date. Delivery fees, if any, are shown before checkout. Roomsir does not offer live GPS tracking; status updates appear on your rental page.
## Collection
Items are collected on the end date. Please have all accessories packed as described in the return instructions.
## Coverage
We validate that your address is within a supported delivery zone before checkout.', false, '2026-12-07 02:24:44.586906+00'),
	('vendor-terms', 'Vendor terms', '2026-12-draft', '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.
## Listings
Vendors must describe items accurately, keep availability up to date and only list items they are entitled to rent out.
## Orders
Vendors confirm or decline bookings promptly. Declining after payment triggers a full refund to the customer.
## Fees and payouts
Roomsir charges a commission on the rental value (shown in your vendor dashboard). Payouts are transferred via Stripe Connect after the rental is completed.
## Quality and safety
Items must be clean, safe and compliant with applicable product-safety law.', false, '2026-12-07 02:24:44.587408+00'),
	('cookies', 'Cookie policy', '2026-12-draft', '> **Draft — not yet reviewed by a lawyer.** This text is a placeholder template and must be reviewed before Roomsir accepts real bookings.
Roomsir uses strictly necessary cookies to keep you signed in, remember your cart and protect forms. With your consent we also record anonymous usage events to improve the marketplace. You can change your choice at any time in the cookie preferences.', false, '2026-12-07 02:24:44.587867+00');
ALTER TABLE public.legal_documents ENABLE TRIGGER ALL;
ALTER TABLE public.notification_preferences DISABLE TRIGGER ALL;
INSERT INTO public.notification_preferences VALUES
	('29d3dbc4-2b97-4d37-80b3-b4595bd61fdf', true, true, false, true, false, '2026-12-07 02:24:44.63073+00'),
	('f510fae3-4ce7-4688-9417-1b8f87f69a32', true, true, false, true, false, '2026-12-07 02:24:44.633228+00'),
	('7d4708b1-f225-4304-926c-f2a0a58fe1cf', true, true, false, true, false, '2026-12-07 02:24:44.63522+00');
ALTER TABLE public.notification_preferences ENABLE TRIGGER ALL;
ALTER TABLE public.notifications DISABLE TRIGGER ALL;
ALTER TABLE public.notifications ENABLE TRIGGER ALL;
ALTER TABLE public.oauth_accounts DISABLE TRIGGER ALL;
ALTER TABLE public.oauth_accounts ENABLE TRIGGER ALL;
ALTER TABLE public.order_events DISABLE TRIGGER ALL;
ALTER TABLE public.order_events ENABLE TRIGGER ALL;
ALTER TABLE public.order_items DISABLE TRIGGER ALL;
ALTER TABLE public.order_items ENABLE TRIGGER ALL;
ALTER TABLE public.rental_extensions DISABLE TRIGGER ALL;
ALTER TABLE public.rental_extensions ENABLE TRIGGER ALL;
ALTER TABLE public.payments DISABLE TRIGGER ALL;
ALTER TABLE public.payments ENABLE TRIGGER ALL;
ALTER TABLE public.payouts DISABLE TRIGGER ALL;
ALTER TABLE public.payouts ENABLE TRIGGER ALL;
ALTER TABLE public.product_categories DISABLE TRIGGER ALL;
INSERT INTO public.product_categories VALUES
	('560bd985-e60d-4695-bebb-9b535f569332', '497d48e0-e2ca-4646-b5b7-72ea944781f3'),
	('aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', '497d48e0-e2ca-4646-b5b7-72ea944781f3'),
	('aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', '589bf273-9769-4a87-ad01-2c7dc221d4ec'),
	('daef66b9-7f9a-45df-b744-192aae5877cd', '497d48e0-e2ca-4646-b5b7-72ea944781f3'),
	('daef66b9-7f9a-45df-b744-192aae5877cd', '782c99df-d9b8-4b8d-9bb5-81153fe7498c'),
	('ecdb065c-16ce-4d32-a9f3-477ffd590210', '589bf273-9769-4a87-ad01-2c7dc221d4ec'),
	('0a0b3705-8408-4384-839a-64a6a8713696', '589bf273-9769-4a87-ad01-2c7dc221d4ec'),
	('4038f896-2f84-41c8-b6bd-5e376a8019dd', '589bf273-9769-4a87-ad01-2c7dc221d4ec'),
	('4038f896-2f84-41c8-b6bd-5e376a8019dd', '06859cd8-74e1-483a-9096-5cd28730e999'),
	('48b84e95-748b-488e-babb-f4a638a2c354', '4397069d-c3b2-4310-8a54-030973b0ce3e'),
	('d890b3f5-749d-4e79-bc16-60640abc4d15', '4397069d-c3b2-4310-8a54-030973b0ce3e'),
	('d890b3f5-749d-4e79-bc16-60640abc4d15', '84fce6c5-cdfc-48d5-8cfa-07db711f05ee'),
	('d890b3f5-749d-4e79-bc16-60640abc4d15', '782c99df-d9b8-4b8d-9bb5-81153fe7498c'),
	('4d3ef20e-92ee-482d-ba9b-88b89771427a', '06859cd8-74e1-483a-9096-5cd28730e999'),
	('47dfc978-744b-42ba-b1b8-e4b5a25cd488', '06859cd8-74e1-483a-9096-5cd28730e999'),
	('19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', '84fce6c5-cdfc-48d5-8cfa-07db711f05ee'),
	('19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', '782c99df-d9b8-4b8d-9bb5-81153fe7498c'),
	('83eb4c80-a5a3-42d8-8ef5-19eb7865a759', '84fce6c5-cdfc-48d5-8cfa-07db711f05ee'),
	('bf97ec4f-16fe-4ed9-ab73-3568ebac6388', '60efadf5-2cbe-416c-a62e-c06ba2bd8156'),
	('bf97ec4f-16fe-4ed9-ab73-3568ebac6388', '589bf273-9769-4a87-ad01-2c7dc221d4ec'),
	('f8a160f8-591a-476e-ad94-16d7acafdf37', '782c99df-d9b8-4b8d-9bb5-81153fe7498c'),
	('03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', '1b65dc12-d497-444a-9fb0-8d1f73659389'),
	('7dd07fe5-9352-4772-8694-f81f71e134f1', '130c850f-9926-4e85-b732-ce5c63b59028');
ALTER TABLE public.product_categories ENABLE TRIGGER ALL;
ALTER TABLE public.product_hotels DISABLE TRIGGER ALL;
INSERT INTO public.product_hotels VALUES
	('560bd985-e60d-4695-bebb-9b535f569332', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7'),
	('daef66b9-7f9a-45df-b744-192aae5877cd', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7'),
	('0a0b3705-8408-4384-839a-64a6a8713696', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7'),
	('48b84e95-748b-488e-babb-f4a638a2c354', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7'),
	('4d3ef20e-92ee-482d-ba9b-88b89771427a', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7'),
	('19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7'),
	('bf97ec4f-16fe-4ed9-ab73-3568ebac6388', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7'),
	('03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', '9557e15d-06fd-4f47-8fc8-e2c62f0999e7');
ALTER TABLE public.product_hotels ENABLE TRIGGER ALL;
ALTER TABLE public.product_images DISABLE TRIGGER ALL;
INSERT INTO public.product_images VALUES
	('9bafa409-b0d9-4805-a02d-b6a68dd52f8b', '560bd985-e60d-4695-bebb-9b535f569332', '791cd4c3-0eee-42b7-8c7e-d4b7439eac47', '/uploads/public/2026-12/qurmEuMD5XbA8BOM-800.webp', '/uploads/public/2026-12/qurmEuMD5XbA8BOM-400.webp 400w, /uploads/public/2026-12/qurmEuMD5XbA8BOM-800.webp 800w, /uploads/public/2026-12/qurmEuMD5XbA8BOM-1600.webp 1600w', 'Nintendo Switch OLED with two controllers (demo illustration)', 0, '2026-12-07 02:24:44.92989+00'),
	('2d1bf58a-2e6f-42c1-a8c7-29b5be9325e3', '560bd985-e60d-4695-bebb-9b535f569332', 'e6b62b8f-3e88-4463-af4b-56b63934f82a', '/uploads/public/2026-12/B2A-1PGRKTF3_ioA-800.webp', '/uploads/public/2026-12/B2A-1PGRKTF3_ioA-400.webp 400w, /uploads/public/2026-12/B2A-1PGRKTF3_ioA-800.webp 800w, /uploads/public/2026-12/B2A-1PGRKTF3_ioA-1600.webp 1600w', 'Nintendo Switch OLED with two controllers (demo illustration)', 1, '2026-12-07 02:24:45.243002+00'),
	('5d3e2d06-560a-4470-a64e-9e18a8197d77', 'aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', 'c5480ee6-90c4-4365-80ee-3e8e78e3bf91', '/uploads/public/2026-12/uSDFp5U7sSbpIlZH-800.webp', '/uploads/public/2026-12/uSDFp5U7sSbpIlZH-400.webp 400w, /uploads/public/2026-12/uSDFp5U7sSbpIlZH-800.webp 800w, /uploads/public/2026-12/uSDFp5U7sSbpIlZH-1600.webp 1600w', 'Portable 4K mini projector (demo illustration)', 0, '2026-12-07 02:24:45.484858+00'),
	('001ffd9c-d5af-4d36-be24-6576b7901e6a', 'aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', 'f6d00e5d-0dbd-481a-9308-36f06eb22aba', '/uploads/public/2026-12/aekl_iFyKGpBRffo-800.webp', '/uploads/public/2026-12/aekl_iFyKGpBRffo-400.webp 400w, /uploads/public/2026-12/aekl_iFyKGpBRffo-800.webp 800w, /uploads/public/2026-12/aekl_iFyKGpBRffo-1600.webp 1600w', 'Portable 4K mini projector (demo illustration)', 1, '2026-12-07 02:24:45.705809+00'),
	('bbd03939-1614-4ba8-990d-ded5fbd20439', 'daef66b9-7f9a-45df-b744-192aae5877cd', '9b2ccdfb-f4b4-4f34-b2c6-b99ad7f51e98', '/uploads/public/2026-12/5_sESFzb2Eo8Tj5a-800.webp', '/uploads/public/2026-12/5_sESFzb2Eo8Tj5a-400.webp 400w, /uploads/public/2026-12/5_sESFzb2Eo8Tj5a-800.webp 800w, /uploads/public/2026-12/5_sESFzb2Eo8Tj5a-1600.webp 1600w', 'Bluetooth party speaker (demo illustration)', 0, '2026-12-07 02:24:45.945621+00'),
	('66364413-2a8c-4b0c-8544-8b39c25a404a', 'daef66b9-7f9a-45df-b744-192aae5877cd', '461dd8a2-d4c7-4dcb-b462-05b202403d75', '/uploads/public/2026-12/KBhjcoqX8vRgQ43p-800.webp', '/uploads/public/2026-12/KBhjcoqX8vRgQ43p-400.webp 400w, /uploads/public/2026-12/KBhjcoqX8vRgQ43p-800.webp 800w, /uploads/public/2026-12/KBhjcoqX8vRgQ43p-1600.webp 1600w', 'Bluetooth party speaker (demo illustration)', 1, '2026-12-07 02:24:46.184039+00'),
	('d5ccd197-dbcd-4763-950a-6e6575f7bf80', 'ecdb065c-16ce-4d32-a9f3-477ffd590210', 'c3c59223-f095-471d-a6fb-bd774c84ee43', '/uploads/public/2026-12/lg1A6t8wFw471T8q-800.webp', '/uploads/public/2026-12/lg1A6t8wFw471T8q-400.webp 400w, /uploads/public/2026-12/lg1A6t8wFw471T8q-800.webp 800w, /uploads/public/2026-12/lg1A6t8wFw471T8q-1600.webp 1600w', 'MacBook Air 13" (M2) (demo illustration)', 0, '2026-12-07 02:24:46.41624+00'),
	('1e6fdf6e-39d1-403e-b12b-16916e8f2898', 'ecdb065c-16ce-4d32-a9f3-477ffd590210', 'c8885dde-8155-428d-8b4c-0af3c6c4ea34', '/uploads/public/2026-12/TIQZ6MyGCiSpZpOO-800.webp', '/uploads/public/2026-12/TIQZ6MyGCiSpZpOO-400.webp 400w, /uploads/public/2026-12/TIQZ6MyGCiSpZpOO-800.webp 800w, /uploads/public/2026-12/TIQZ6MyGCiSpZpOO-1600.webp 1600w', 'MacBook Air 13" (M2) (demo illustration)', 1, '2026-12-07 02:24:46.641186+00'),
	('0e811d0e-b0e5-48e4-aadc-bd03c8b882df', '0a0b3705-8408-4384-839a-64a6a8713696', 'e4bb7284-e010-4b15-a1f4-04ff8bc436f0', '/uploads/public/2026-12/CzynoGWBUMuO6Rir-800.webp', '/uploads/public/2026-12/CzynoGWBUMuO6Rir-400.webp 400w, /uploads/public/2026-12/CzynoGWBUMuO6Rir-800.webp 800w, /uploads/public/2026-12/CzynoGWBUMuO6Rir-1600.webp 1600w', '27" 4K USB-C monitor (demo illustration)', 0, '2026-12-07 02:24:46.879238+00'),
	('6aacbd07-3462-4731-9353-9e60615d49f9', '0a0b3705-8408-4384-839a-64a6a8713696', '45bae339-a490-4a20-b550-b467ab82013a', '/uploads/public/2026-12/adM4LBfSajppZkx_-800.webp', '/uploads/public/2026-12/adM4LBfSajppZkx_-400.webp 400w, /uploads/public/2026-12/adM4LBfSajppZkx_-800.webp 800w, /uploads/public/2026-12/adM4LBfSajppZkx_-1600.webp 1600w', '27" 4K USB-C monitor (demo illustration)', 1, '2026-12-07 02:24:47.103114+00'),
	('a11cef4f-4cd4-4636-8729-e108eda22281', '4038f896-2f84-41c8-b6bd-5e376a8019dd', 'c1e64ab7-a30b-47ac-9d33-4422621a8f80', '/uploads/public/2026-12/j5ubR1Rr9-LLha6r-800.webp', '/uploads/public/2026-12/j5ubR1Rr9-LLha6r-400.webp 400w, /uploads/public/2026-12/j5ubR1Rr9-LLha6r-800.webp 800w, /uploads/public/2026-12/j5ubR1Rr9-LLha6r-1600.webp 1600w', 'iPad 10th gen with kids case (demo illustration)', 0, '2026-12-07 02:24:47.344121+00'),
	('fc40e6f0-8f51-4573-a618-ade881f1e743', '4038f896-2f84-41c8-b6bd-5e376a8019dd', '9902b489-94d2-4276-80c0-99b9ba583069', '/uploads/public/2026-12/PkiGmVbMptbrEr7d-800.webp', '/uploads/public/2026-12/PkiGmVbMptbrEr7d-400.webp 400w, /uploads/public/2026-12/PkiGmVbMptbrEr7d-800.webp 800w, /uploads/public/2026-12/PkiGmVbMptbrEr7d-1600.webp 1600w', 'iPad 10th gen with kids case (demo illustration)', 1, '2026-12-07 02:24:47.555055+00'),
	('3906068b-2fef-4594-b09d-b4f69000ec70', '48b84e95-748b-488e-babb-f4a638a2c354', '93c23f74-9b4b-4f1f-9ff3-dc02c0eeac97', '/uploads/public/2026-12/xAJ0AYOYcvd3DKmv-800.webp', '/uploads/public/2026-12/xAJ0AYOYcvd3DKmv-400.webp 400w, /uploads/public/2026-12/xAJ0AYOYcvd3DKmv-800.webp 800w, /uploads/public/2026-12/xAJ0AYOYcvd3DKmv-1600.webp 1600w', 'Sony Alpha mirrorless camera kit (demo illustration)', 0, '2026-12-07 02:24:47.780548+00'),
	('96092021-37ba-4bd5-9856-a870c9e3a898', '48b84e95-748b-488e-babb-f4a638a2c354', '5451136b-ea82-4924-8b52-b082fe2e56c3', '/uploads/public/2026-12/nov6fHu0GAgVpMFg-800.webp', '/uploads/public/2026-12/nov6fHu0GAgVpMFg-400.webp 400w, /uploads/public/2026-12/nov6fHu0GAgVpMFg-800.webp 800w, /uploads/public/2026-12/nov6fHu0GAgVpMFg-1600.webp 1600w', 'Sony Alpha mirrorless camera kit (demo illustration)', 1, '2026-12-07 02:24:47.993482+00'),
	('2a045d62-724a-4c16-8d2b-2a26c8ad6f98', 'd890b3f5-749d-4e79-bc16-60640abc4d15', 'adfc8daa-2f95-4387-9a42-fb6f9171c9c2', '/uploads/public/2026-12/9AWogLHUu6-n8HFt-800.webp', '/uploads/public/2026-12/9AWogLHUu6-n8HFt-400.webp 400w, /uploads/public/2026-12/9AWogLHUu6-n8HFt-800.webp 800w, /uploads/public/2026-12/9AWogLHUu6-n8HFt-1600.webp 1600w', 'Action camera with mounts (demo illustration)', 0, '2026-12-07 02:24:48.217191+00'),
	('91192d68-f722-4687-8503-46573c02da05', 'd890b3f5-749d-4e79-bc16-60640abc4d15', '56dc07a9-59cc-41a1-99ca-9494b79a7277', '/uploads/public/2026-12/sHRRzT0YJ8H75r-a-800.webp', '/uploads/public/2026-12/sHRRzT0YJ8H75r-a-400.webp 400w, /uploads/public/2026-12/sHRRzT0YJ8H75r-a-800.webp 800w, /uploads/public/2026-12/sHRRzT0YJ8H75r-a-1600.webp 1600w', 'Action camera with mounts (demo illustration)', 1, '2026-12-07 02:24:48.445959+00'),
	('1b7653e7-6eac-4ec4-9742-ecf450d01f50', '4d3ef20e-92ee-482d-ba9b-88b89771427a', '62dad0c6-b27e-415f-bd21-78211d5dc25c', '/uploads/public/2026-12/nSt2Cmf_CSJA-ccl-800.webp', '/uploads/public/2026-12/nSt2Cmf_CSJA-ccl-400.webp 400w, /uploads/public/2026-12/nSt2Cmf_CSJA-ccl-800.webp 800w, /uploads/public/2026-12/nSt2Cmf_CSJA-ccl-1600.webp 1600w', 'Compact travel stroller (demo illustration)', 0, '2026-12-07 02:24:48.693907+00'),
	('5a8199a2-0b21-43b8-9f19-0ef24ab00500', '4d3ef20e-92ee-482d-ba9b-88b89771427a', '9b8260a6-bd33-462c-a78f-accdbb1ffe4b', '/uploads/public/2026-12/qMc6bHjUIC2t3jX3-800.webp', '/uploads/public/2026-12/qMc6bHjUIC2t3jX3-400.webp 400w, /uploads/public/2026-12/qMc6bHjUIC2t3jX3-800.webp 800w, /uploads/public/2026-12/qMc6bHjUIC2t3jX3-1600.webp 1600w', 'Compact travel stroller (demo illustration)', 1, '2026-12-07 02:24:48.916554+00'),
	('274a1cf5-f3f8-4586-b4e9-1b20cad5bbb8', '47dfc978-744b-42ba-b1b8-e4b5a25cd488', 'b4f2b625-6545-4618-b9b2-6ceb74f2306e', '/uploads/public/2026-12/mI9_xfKWxS_2E0Xr-800.webp', '/uploads/public/2026-12/mI9_xfKWxS_2E0Xr-400.webp 400w, /uploads/public/2026-12/mI9_xfKWxS_2E0Xr-800.webp 800w, /uploads/public/2026-12/mI9_xfKWxS_2E0Xr-1600.webp 1600w', 'Travel cot with mattress (demo illustration)', 0, '2026-12-07 02:24:49.146118+00'),
	('8e11278e-bb5a-4782-b9e4-5f20e37089ca', '47dfc978-744b-42ba-b1b8-e4b5a25cd488', 'b8c49f9e-22c5-49d6-ad2c-bf80ccb85048', '/uploads/public/2026-12/nLrR-_eWYW8jYTzz-800.webp', '/uploads/public/2026-12/nLrR-_eWYW8jYTzz-400.webp 400w, /uploads/public/2026-12/nLrR-_eWYW8jYTzz-800.webp 800w, /uploads/public/2026-12/nLrR-_eWYW8jYTzz-1600.webp 1600w', 'Travel cot with mattress (demo illustration)', 1, '2026-12-07 02:24:49.368584+00'),
	('08a102fd-f7f0-4461-aa0a-a97cdcc90709', '19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', '397d90fc-50a8-4199-a24f-359524f92053', '/uploads/public/2026-12/ZgaZ-U62_8GajzkL-800.webp', '/uploads/public/2026-12/ZgaZ-U62_8GajzkL-400.webp 400w, /uploads/public/2026-12/ZgaZ-U62_8GajzkL-800.webp 800w, /uploads/public/2026-12/ZgaZ-U62_8GajzkL-1600.webp 1600w', 'City e-bike (demo illustration)', 0, '2026-12-07 02:24:49.589908+00'),
	('cb014f4a-b9b7-4910-8267-1418eca05f93', '19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', 'fe856023-5c97-4b56-88fe-4c1518ccf036', '/uploads/public/2026-12/jN-VZ2Vbplsliez8-800.webp', '/uploads/public/2026-12/jN-VZ2Vbplsliez8-400.webp 400w, /uploads/public/2026-12/jN-VZ2Vbplsliez8-800.webp 800w, /uploads/public/2026-12/jN-VZ2Vbplsliez8-1600.webp 1600w', 'City e-bike (demo illustration)', 1, '2026-12-07 02:24:49.819724+00'),
	('df60fa6d-87e4-4ef4-b9aa-fdb8ed975abb', '83eb4c80-a5a3-42d8-8ef5-19eb7865a759', '5b2ade74-0995-46cc-8bed-25b4752cb183', '/uploads/public/2026-12/gO17-z0nBEJ0Q7aH-800.webp', '/uploads/public/2026-12/gO17-z0nBEJ0Q7aH-400.webp 400w, /uploads/public/2026-12/gO17-z0nBEJ0Q7aH-800.webp 800w, /uploads/public/2026-12/gO17-z0nBEJ0Q7aH-1600.webp 1600w', 'Yoga & home workout set (demo illustration)', 0, '2026-12-07 02:24:50.04088+00'),
	('c2493b00-0369-405e-849d-c1aabc252d09', '83eb4c80-a5a3-42d8-8ef5-19eb7865a759', '3bd3b9d7-22c1-4a3b-be8f-8177649a519b', '/uploads/public/2026-12/Uph8t_PcyVStukXx-800.webp', '/uploads/public/2026-12/Uph8t_PcyVStukXx-400.webp 400w, /uploads/public/2026-12/Uph8t_PcyVStukXx-800.webp 800w, /uploads/public/2026-12/Uph8t_PcyVStukXx-1600.webp 1600w', 'Yoga & home workout set (demo illustration)', 1, '2026-12-07 02:24:50.261238+00'),
	('31f899f7-a33a-4151-a451-20242b7c072b', 'bf97ec4f-16fe-4ed9-ab73-3568ebac6388', 'bd3d2a87-871c-4294-b7c5-ec71d7ec408a', '/uploads/public/2026-12/PmpM2w-u9r_qOvdm-800.webp', '/uploads/public/2026-12/PmpM2w-u9r_qOvdm-400.webp 400w, /uploads/public/2026-12/PmpM2w-u9r_qOvdm-800.webp 800w, /uploads/public/2026-12/PmpM2w-u9r_qOvdm-1600.webp 1600w', 'Universal travel adapter & power bank kit (demo illustration)', 0, '2026-12-07 02:24:50.480918+00'),
	('f8a5aa4c-e93f-443d-a783-a8efb42cde58', 'bf97ec4f-16fe-4ed9-ab73-3568ebac6388', '88e385a2-f122-4130-9961-4ab0a088211a', '/uploads/public/2026-12/sXT0LXixyFYg4J3k-800.webp', '/uploads/public/2026-12/sXT0LXixyFYg4J3k-400.webp 400w, /uploads/public/2026-12/sXT0LXixyFYg4J3k-800.webp 800w, /uploads/public/2026-12/sXT0LXixyFYg4J3k-1600.webp 1600w', 'Universal travel adapter & power bank kit (demo illustration)', 1, '2026-12-07 02:24:50.69533+00'),
	('2e84d8cb-7c08-418d-a496-0f6bf4667c54', 'f8a160f8-591a-476e-ad94-16d7acafdf37', 'da299ce7-456a-4bd8-a8eb-e5c3d60c095d', '/uploads/public/2026-12/l17N5FuttFfZ7k1q-800.webp', '/uploads/public/2026-12/l17N5FuttFfZ7k1q-400.webp 400w, /uploads/public/2026-12/l17N5FuttFfZ7k1q-800.webp 800w, /uploads/public/2026-12/l17N5FuttFfZ7k1q-1600.webp 1600w', 'Beach day kit (demo illustration)', 0, '2026-12-07 02:24:50.920528+00'),
	('dbb6403a-0771-4533-b3f4-cfe08b9e4000', 'f8a160f8-591a-476e-ad94-16d7acafdf37', '62604bb2-8213-4363-8f96-eb964be196c1', '/uploads/public/2026-12/GR7SZXuV-7RIytLR-800.webp', '/uploads/public/2026-12/GR7SZXuV-7RIytLR-400.webp 400w, /uploads/public/2026-12/GR7SZXuV-7RIytLR-800.webp 800w, /uploads/public/2026-12/GR7SZXuV-7RIytLR-1600.webp 1600w', 'Beach day kit (demo illustration)', 1, '2026-12-07 02:24:51.134317+00'),
	('4f6786a8-0be0-48e7-9f71-fb4b76abc7f5', '03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', 'bf99c8a5-9232-4993-878b-f563a582eae8', '/uploads/public/2026-12/ydgkIOT7XU07eIC2-800.webp', '/uploads/public/2026-12/ydgkIOT7XU07eIC2-400.webp 400w, /uploads/public/2026-12/ydgkIOT7XU07eIC2-800.webp 800w, /uploads/public/2026-12/ydgkIOT7XU07eIC2-1600.webp 1600w', 'Professional hair dryer & styler (demo illustration)', 0, '2026-12-07 02:24:51.35295+00'),
	('aa96d6ae-1409-46a4-a6ff-cf913743712e', '03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', 'd1bead3a-64db-4374-821e-55e184947491', '/uploads/public/2026-12/SUXeBEu6F7t80VxH-800.webp', '/uploads/public/2026-12/SUXeBEu6F7t80VxH-400.webp 400w, /uploads/public/2026-12/SUXeBEu6F7t80VxH-800.webp 800w, /uploads/public/2026-12/SUXeBEu6F7t80VxH-1600.webp 1600w', 'Professional hair dryer & styler (demo illustration)', 1, '2026-12-07 02:24:51.571391+00'),
	('08a3dc3b-3137-47c1-8e09-8e531edc6a33', '7dd07fe5-9352-4772-8694-f81f71e134f1', 'd9707099-7456-414f-bbcf-8f614db054dc', '/uploads/public/2026-12/ou4nZWSJQN3yhwgC-800.webp', '/uploads/public/2026-12/ou4nZWSJQN3yhwgC-400.webp 400w, /uploads/public/2026-12/ou4nZWSJQN3yhwgC-800.webp 800w, /uploads/public/2026-12/ou4nZWSJQN3yhwgC-1600.webp 1600w', 'Espresso machine with grinder (demo illustration)', 0, '2026-12-07 02:24:51.805569+00'),
	('01cfff00-fbe7-4c64-9c2d-dc375cca15df', '7dd07fe5-9352-4772-8694-f81f71e134f1', '5c2556cd-30ad-4de8-a47d-8b88a81b2b51', '/uploads/public/2026-12/6WFMiIjtMVbfLGcm-800.webp', '/uploads/public/2026-12/6WFMiIjtMVbfLGcm-400.webp 400w, /uploads/public/2026-12/6WFMiIjtMVbfLGcm-800.webp 800w, /uploads/public/2026-12/6WFMiIjtMVbfLGcm-1600.webp 1600w', 'Espresso machine with grinder (demo illustration)', 1, '2026-12-07 02:24:52.030126+00');
ALTER TABLE public.product_images ENABLE TRIGGER ALL;
ALTER TABLE public.product_service_areas DISABLE TRIGGER ALL;
INSERT INTO public.product_service_areas VALUES
	('560bd985-e60d-4695-bebb-9b535f569332', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('560bd985-e60d-4695-bebb-9b535f569332', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('560bd985-e60d-4695-bebb-9b535f569332', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('aae77ac4-a6e1-4d51-b8f1-5ca61337a3cb', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('daef66b9-7f9a-45df-b744-192aae5877cd', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('daef66b9-7f9a-45df-b744-192aae5877cd', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('daef66b9-7f9a-45df-b744-192aae5877cd', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('ecdb065c-16ce-4d32-a9f3-477ffd590210', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('0a0b3705-8408-4384-839a-64a6a8713696', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('0a0b3705-8408-4384-839a-64a6a8713696', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('0a0b3705-8408-4384-839a-64a6a8713696', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('4038f896-2f84-41c8-b6bd-5e376a8019dd', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('4038f896-2f84-41c8-b6bd-5e376a8019dd', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('4038f896-2f84-41c8-b6bd-5e376a8019dd', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('48b84e95-748b-488e-babb-f4a638a2c354', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('48b84e95-748b-488e-babb-f4a638a2c354', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('48b84e95-748b-488e-babb-f4a638a2c354', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('d890b3f5-749d-4e79-bc16-60640abc4d15', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('4d3ef20e-92ee-482d-ba9b-88b89771427a', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('4d3ef20e-92ee-482d-ba9b-88b89771427a', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('4d3ef20e-92ee-482d-ba9b-88b89771427a', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('47dfc978-744b-42ba-b1b8-e4b5a25cd488', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('47dfc978-744b-42ba-b1b8-e4b5a25cd488', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('47dfc978-744b-42ba-b1b8-e4b5a25cd488', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('19d7111a-f7b0-4f08-8ed8-5a40d1f958ff', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('83eb4c80-a5a3-42d8-8ef5-19eb7865a759', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('bf97ec4f-16fe-4ed9-ab73-3568ebac6388', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('bf97ec4f-16fe-4ed9-ab73-3568ebac6388', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('bf97ec4f-16fe-4ed9-ab73-3568ebac6388', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('f8a160f8-591a-476e-ad94-16d7acafdf37', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('f8a160f8-591a-476e-ad94-16d7acafdf37', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('f8a160f8-591a-476e-ad94-16d7acafdf37', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('03d05e2a-f813-41f4-a4fb-99ef9fb9a0da', '4bfc44ac-54e2-49d7-82ca-acd828676fd4'),
	('7dd07fe5-9352-4772-8694-f81f71e134f1', 'daf33874-4576-45c8-b0bc-962f2449a1e7');
ALTER TABLE public.product_service_areas ENABLE TRIGGER ALL;
ALTER TABLE public.refunds DISABLE TRIGGER ALL;
ALTER TABLE public.refunds ENABLE TRIGGER ALL;
ALTER TABLE public.reviews DISABLE TRIGGER ALL;
ALTER TABLE public.reviews ENABLE TRIGGER ALL;
ALTER TABLE public.saved_places DISABLE TRIGGER ALL;
ALTER TABLE public.saved_places ENABLE TRIGGER ALL;
ALTER TABLE public.sessions DISABLE TRIGGER ALL;
ALTER TABLE public.sessions ENABLE TRIGGER ALL;
ALTER TABLE public.stripe_events DISABLE TRIGGER ALL;
ALTER TABLE public.stripe_events ENABLE TRIGGER ALL;
ALTER TABLE public.support_messages DISABLE TRIGGER ALL;
ALTER TABLE public.support_messages ENABLE TRIGGER ALL;
ALTER TABLE public.user_roles DISABLE TRIGGER ALL;
INSERT INTO public.user_roles VALUES
	('29d3dbc4-2b97-4d37-80b3-b4595bd61fdf', 'customer', '2026-12-07 02:24:44.629863+00'),
	('f510fae3-4ce7-4688-9417-1b8f87f69a32', 'customer', '2026-12-07 02:24:44.632193+00'),
	('f510fae3-4ce7-4688-9417-1b8f87f69a32', 'vendor', '2026-12-07 02:24:44.632732+00'),
	('7d4708b1-f225-4304-926c-f2a0a58fe1cf', 'customer', '2026-12-07 02:24:44.634271+00'),
	('7d4708b1-f225-4304-926c-f2a0a58fe1cf', 'admin', '2026-12-07 02:24:44.634708+00');
ALTER TABLE public.user_roles ENABLE TRIGGER ALL;
ALTER TABLE public.vendor_categories DISABLE TRIGGER ALL;
ALTER TABLE public.vendor_categories ENABLE TRIGGER ALL;
ALTER TABLE public.vendor_change_requests DISABLE TRIGGER ALL;
ALTER TABLE public.vendor_change_requests ENABLE TRIGGER ALL;
ALTER TABLE public.vendor_documents DISABLE TRIGGER ALL;
ALTER TABLE public.vendor_documents ENABLE TRIGGER ALL;
ALTER TABLE public.vendor_invitations DISABLE TRIGGER ALL;
ALTER TABLE public.vendor_invitations ENABLE TRIGGER ALL;
ALTER TABLE public.vendor_members DISABLE TRIGGER ALL;
INSERT INTO public.vendor_members VALUES
	('ec10b6a8-efa6-446e-8c80-21b23d63176f', 'f510fae3-4ce7-4688-9417-1b8f87f69a32', 'owner', '2026-12-07 02:24:44.63664+00');
ALTER TABLE public.vendor_members ENABLE TRIGGER ALL;
ALTER TABLE public.vendor_service_areas DISABLE TRIGGER ALL;
INSERT INTO public.vendor_service_areas VALUES
	('ec10b6a8-efa6-446e-8c80-21b23d63176f', 'daf33874-4576-45c8-b0bc-962f2449a1e7'),
	('ec10b6a8-efa6-446e-8c80-21b23d63176f', '1fff0c12-ccfe-42d8-ae40-466c3af5239a'),
	('ec10b6a8-efa6-446e-8c80-21b23d63176f', '4bfc44ac-54e2-49d7-82ca-acd828676fd4');
ALTER TABLE public.vendor_service_areas ENABLE TRIGGER ALL;
SELECT pg_catalog.setval('public.analytics_events_id_seq', 1, false);
SELECT pg_catalog.setval('public.audit_logs_id_seq', 1, false);
SELECT pg_catalog.setval('public.consent_records_id_seq', 1, false);
SELECT pg_catalog.setval('public.jobs_id_seq', 1, false);
SELECT pg_catalog.setval('public.order_events_id_seq', 1, false);
SELECT pg_catalog.setval('public.order_number_seq', 100001, false);
