import { rowToPost } from "@/lib/mappers/post-mapper";
import { publicationStateForPost, publicationStateForPosts } from "@/lib/posts/post-publication-state";
import type { posts } from "@/lib/db/schema";
import type { Post } from "@/types/post";

type PostRow = typeof posts.$inferSelect;

export async function rowToEnrichedPost(userId: string, row: PostRow): Promise<Post> {
  const post = rowToPost(row);
  const publication = await publicationStateForPost(userId, row);
  return publication ? { ...post, publication } : post;
}

export async function rowsToEnrichedPosts(userId: string, rows: PostRow[]): Promise<Post[]> {
  const base = rows.map(rowToPost);
  const publications = await publicationStateForPosts(userId, rows);
  return base.map((post) => {
    const publication = publications.get(post.id);
    return publication ? { ...post, publication } : post;
  });
}