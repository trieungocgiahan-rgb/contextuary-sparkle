<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Sitemap
- Use the router-derived sitemap helper and require an explicit staticData.sitemap decision on every route; exclude the authenticated subtree so private pages cannot be advertised.

## AI calls
- New AI Gateway calls use `@lovable.dev/ai-gateway` in a `*.server.ts` helper (types in `src/generated/ai-gateway`); existing Vercel AI SDK calls stay until deliberately migrated, so one feature never mixes both.
