-- Technical SEO (indexability → sitemap) hourly instead of daily, so live products reach the sitemap the same hour (14 Dec 2026).
UPDATE agent_definitions SET schedule = '50 * * * *' WHERE code = 'A23' AND schedule = '0 9 * * *';
