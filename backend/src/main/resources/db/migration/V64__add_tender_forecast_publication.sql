-- Day a purchase project (APProch) plans to publish its consultation: once passed,
-- the project leaves « AO à venir ». Null for the notices.
ALTER TABLE tender ADD COLUMN forecast_publication DATE;
