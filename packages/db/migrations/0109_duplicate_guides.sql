-- 25 Dec 2026: A25 had published 33 guides about 4 categories, because A26's check wiped the category A25 stores and its
-- "no guide in 30 days" rule never matched. Keep the newest published guide per category and archive the older ones.
-- Nothing is deleted: the text stays, "replacedBy" holds the kept guide, and the old address redirects to it.
WITH cat AS (
  SELECT a.id, a.slug, a.published_at,
         coalesce(a.verification->>'categoryId',
                  (SELECT p.category_id::text FROM products p WHERE p.id = ANY(a.product_ids) AND p.category_id IS NOT NULL
                    GROUP BY p.category_id ORDER BY count(*) DESC, p.category_id LIMIT 1)) category
    FROM articles a WHERE a.generated_by='A25' AND a.status='published'
), ranked AS (
  SELECT id, first_value(slug) OVER w keep, row_number() OVER w n FROM cat WHERE category IS NOT NULL
  WINDOW w AS (PARTITION BY category ORDER BY published_at DESC NULLS LAST, id)
)
UPDATE articles a SET status='archived', updated_at=now(),
       verification = coalesce(a.verification,'{}'::jsonb) || jsonb_build_object('replacedBy', r.keep, 'archivedReason', 'duplicate guide for the same category')
  FROM ranked r WHERE r.id=a.id AND r.n > 1;
