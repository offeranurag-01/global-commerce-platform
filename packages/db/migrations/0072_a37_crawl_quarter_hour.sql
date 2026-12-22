-- 22 Dec 2026 (owner floor: at least 1,000 fresh published addresses a day; 21 Dec found 737). A37's hourly run could crawl only
-- ~90 company sites inside its time box. A37 now also runs at :05, :35 and :50 for the free crawler only (no AI, no emails);
-- the :20 run is unchanged (discovery, sending, research). Only changes the default schedule, not one the owner edited.
UPDATE agent_definitions SET schedule='5,20,35,50 * * * *', updated_at=now() WHERE code='A37' AND schedule='20 * * * *';
