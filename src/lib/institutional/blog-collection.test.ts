import { describe, expect, it } from "vitest";
import { blog } from "../../../source.config";
import { researchArticles } from "./research";

describe("compiled blog collection", () => {
  // Compiling all archived MDX ran Vercel builds out of memory; only published articles compile.
  it("compiles exactly the published research registry", () => {
    expect(blog.docs.files).toEqual(researchArticles.map((article) => `${article.slug}.mdx`));
  });
});
