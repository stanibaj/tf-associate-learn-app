# Project skills: sources and pins

Copied (not installed through `npx skills` or the plugin marketplace) so they are
versioned with this repo and pinned to a reviewed commit. Every `SKILL.md`, every
script and a pattern scan of the supporting files were reviewed before copying
(2026-12-21). To update one: clone the source at a new commit, review the diff,
copy the folder over, and update the commit below.

| Skill folder | Source repo | Path in repo | Commit |
| --- | --- | --- | --- |
| frontend-design | github.com/anthropics/skills | skills/frontend-design | c82f95bc9d46711013adb11f692bcd915f559ce0 |
| webapp-testing | github.com/anthropics/skills | skills/webapp-testing | c82f95bc9d46711013adb11f692bcd915f559ce0 |
| web-design-guidelines | github.com/vercel-labs/agent-skills | skills/web-design-guidelines | 18e8440f8e9eebe072fe1617bf19af957e942a97 |
| vercel-react-best-practices | github.com/vercel-labs/agent-skills | skills/react-best-practices (renamed upstream from vercel-react-best-practices) | 18e8440f8e9eebe072fe1617bf19af957e942a97 |
| test-driven-development | github.com/obra/superpowers | skills/test-driven-development | 522986dabe61efd8bee711a6ffe30df679cf6195 |
| systematic-debugging | github.com/obra/superpowers | skills/systematic-debugging | 522986dabe61efd8bee711a6ffe30df679cf6195 |
| verification-before-completion | github.com/obra/superpowers | skills/verification-before-completion | 522986dabe61efd8bee711a6ffe30df679cf6195 |
| terraform-style-guide | github.com/hashicorp/agent-skills | plugins/terraform/skills/terraform-style-guide | 5e30fa5c867ba6777c37e4206babfd08049c396f |
| terraform-test | github.com/hashicorp/agent-skills | plugins/terraform/skills/terraform-test | 5e30fa5c867ba6777c37e4206babfd08049c396f |

Only the three Superpowers skills the spec names were copied, not the whole
plugin. Licences: anthropics skills ship `LICENSE.txt` in their folders;
`LICENSE.superpowers` (MIT); `LICENSE.hashicorp-agent-skills`; the Vercel skills
declare MIT in their metadata.
