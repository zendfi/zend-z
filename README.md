# zend-z

`<slug>.z.usezend.app`: a ZApp at its own address. A full-window frame around Zend's page for the
app, with the app's name, icon and colour on the tab and in the link preview. See `api/frame.js`
for how it decides, and `zend-appkit/docs` / `zend-docs/guides/screen.mdx` for what developers do.

```bash
npm test                 # the frame function, with a mocked listing
vercel deploy --prod     # project: blessed-tosin-oyinbos-projects/zend-z
```

## DNS (name.com) and certificates

| Type | Host | Answer |
|---|---|---|
| CNAME | `z` | `7ac958d519bd097b.vercel-dns-017.com` |
| CNAME | `*.z` | `7ac958d519bd097b.vercel-dns-017.com` |
| TXT | `_acme-challenge.z` | the value `vercel certs issue --challenge-only` prints |

Vercel can't host a zone for a subdomain, so `z` is **not** delegated with NS records.

The wildcard certificate (`*.z.usezend.app`) was issued by hand with a DNS challenge, so it does
**not renew itself**. It expires **2027-03-25**. Renew it before then:

```bash
vercel certs issue '*.z.usezend.app' --challenge-only   # prints a TXT value
# set _acme-challenge.z (TXT) at name.com to that value
vercel certs issue '*.z.usezend.app'
```

`z.usezend.app` itself has an ordinary certificate that Vercel renews.
