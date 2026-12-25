-- 25 Dec 2026 (owner: "we fix in next post", via the plants thread): the 29 Dec corporate-gifting plant post made a claim about
-- how long a plant lasts that we can't back up. New first line in the title and the text; the rest of the post is unchanged.
-- Only the two waiting rows from 0101 (Facebook and Instagram, 29 Dec 12:30 PM IST) match; a published row is never touched.
UPDATE social_posts SET content = content || jsonb_build_object(
    'title', 'Planning gifts for clients, staff or partners in 2027? Consider a live desk plant, arranged by hand.',
    'text', replace(content->>'text',
      'Planning gifts for clients, staff or partners in 2027? A live desk plant stays on the table long after the sweets are gone.',
      'Planning gifts for clients, staff or partners in 2027? Consider a live desk plant, arranged by hand.'))
 WHERE created_by = 'plant-gifts' AND status = 'approved' AND content->>'campaign' = 'c59-corporate-gifting'
   AND content->>'text' LIKE 'Planning gifts for clients, staff or partners in 2027? A live desk plant stays on the table%';
