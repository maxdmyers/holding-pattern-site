# Holding Pattern: web site

The landing page, the support page and the privacy policy for the iOS game Holding Pattern.

- Landing page: https://playholdingpattern.com/
- Support: https://playholdingpattern.com/support.html
- Privacy policy: https://playholdingpattern.com/privacy.html

The site is plain HTML, CSS and JavaScript. There is no build step. `field.js` is the small playable game at the top of the landing page.

## Deploy

The site is a Cloudflare Worker with static assets (`wrangler.jsonc`). `worker.js` sends `www` to the bare domain. A push to GitHub does not deploy. After a change:

```
npx wrangler deploy
```

The GitHub Pages copy has the same custom domain (`CNAME`), so the old `maxdmyers.github.io/holding-pattern-site/` addresses redirect to the new domain.
