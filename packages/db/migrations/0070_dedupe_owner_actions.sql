-- 22 Dec 2026 (owner's 21 Dec report: 99 open actions, the same notices repeated). Keep only the newest open copy of each
-- notice an agent raised more than once; older copies are dismissed, not deleted. From now on the agent context does the
-- same whenever a notice is raised again.
UPDATE owner_actions o SET status='dismissed', resolved_at=now()
 WHERE o.status='open'
   AND EXISTS (SELECT 1 FROM owner_actions n WHERE n.status='open' AND n.created_by=o.created_by AND n.title=o.title
                 AND (n.created_at > o.created_at OR (n.created_at = o.created_at AND n.id > o.id)));
