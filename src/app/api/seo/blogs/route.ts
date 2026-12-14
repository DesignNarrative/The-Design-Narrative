import { mutateDb, readDb, sanitizeBlogPost } from '@/lib/seo/store';
import { fail, guard, json, readBody, safeServerError } from '@/lib/seo/api';

export async function GET(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;

  const db = await readDb();
  return json({ blogs: db.blogs || [] });
}

export async function POST(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;

  const body = await readBody<{ blog?: unknown }>(req, 500_000);
  if (!body || typeof body.blog !== 'object') return fail('Invalid data.');

  const post = sanitizeBlogPost(body.blog);
  try {
    const db = await mutateDb(`Created blog post: "${post.title}"`, (d) => {
      let uniqueSlug = post.slug;
      let counter = 1;
      while (d.blogs.some((b) => b.slug === uniqueSlug && b.id !== post.id)) {
        uniqueSlug = `${post.slug}-${counter}`;
        counter++;
      }
      post.slug = uniqueSlug;
      d.blogs.unshift(post);
    });

    return json({ ok: true, blog: post, blogs: db.blogs });
  } catch (e) {
    return safeServerError(e, 'Could not create blog post.');
  }
}
