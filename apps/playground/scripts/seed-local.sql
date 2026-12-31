INSERT INTO pages (
  id,
  slug,
  locale,
  title,
  content,
  published_title,
  published_content,
  status,
  created_at,
  updated_at,
  published_at
)
VALUES
  (
    'playground-home-en',
    'home',
    'en',
    'Junext Platform Playground',
    'This published content was read directly from the local D1 database during SSR.',
    'Junext Platform Playground',
    'This published content was read directly from the local D1 database during SSR.',
    'published',
    1798488000000,
    1798488000000,
    1798488000000
  ),
  (
    'playground-about-en',
    'about',
    'en',
    'About the playground',
    'Client navigation loads this published page from the public API contract.',
    'About the playground',
    'Client navigation loads this published page from the public API contract.',
    'published',
    1798488000000,
    1798488000000,
    1798488000000
  ),
  (
    'playground-draft-en',
    'draft',
    'en',
    'Hidden draft',
    'This content must not be visible on a public route.',
    NULL,
    NULL,
    'draft',
    1798488000000,
    1798488000000,
    NULL
  )
ON CONFLICT (id) DO UPDATE SET
  slug = excluded.slug,
  locale = excluded.locale,
  title = excluded.title,
  content = excluded.content,
  published_title = excluded.published_title,
  published_content = excluded.published_content,
  status = excluded.status,
  updated_at = excluded.updated_at,
  published_at = excluded.published_at;

INSERT INTO navigations (
  id,
  key,
  locale,
  title,
  status,
  created_at,
  updated_at,
  published_at
)
VALUES (
  'playground-main-en',
  'main',
  'en',
  'Main navigation',
  'published',
  1798488000000,
  1798488000000,
  1798488000000
)
ON CONFLICT (id) DO UPDATE SET
  key = excluded.key,
  locale = excluded.locale,
  title = excluded.title,
  status = excluded.status,
  updated_at = excluded.updated_at,
  published_at = excluded.published_at;

INSERT INTO navigation_items (id, navigation_id, label, href, position)
VALUES
  ('playground-main-home', 'playground-main-en', 'Home', '/', 0),
  ('playground-main-about', 'playground-main-en', 'About', '/about', 1)
ON CONFLICT (id) DO UPDATE SET
  navigation_id = excluded.navigation_id,
  label = excluded.label,
  href = excluded.href,
  position = excluded.position;

INSERT INTO media (id, storage_key, file_name, content_type, byte_size, alt_text, created_at)
VALUES (
  'playground-mark',
  'playground/mark.svg',
  'mark.svg',
  'image/svg+xml',
  128,
  'Junext platform mark',
  1798488000000
)
ON CONFLICT (id) DO UPDATE SET
  storage_key = excluded.storage_key,
  file_name = excluded.file_name,
  content_type = excluded.content_type,
  byte_size = excluded.byte_size,
  alt_text = excluded.alt_text;
