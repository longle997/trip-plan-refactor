# Workspace and repository setup

Read during setup. First determine Git roots, not just folders. A monorepo has one Git root and several area paths; separate repositories have independent HEAD, status, branch and delivery. Never treat the parent folder as one Git root unless verified. Use relative paths anchored to a confirmed root and resolve them to actual paths at runtime; do not rely on the terminal's current directory.

## Example: separate repositories

```text
project-workspace/
  project.code-workspace         # optional local VS Code workspace file
  project-be/                   # Git root, chosen workflow home
  project-fe/                   # Git root
  project-sql/                  # Git root
  project-terraform/            # Git root
```

For VS Code/Cursor, create or open a workspace with exactly the required folders. Use the IDE's Add Folder to Workspace/open workspace action; verify the selected host session can access all roots. Example portable VS Code workspace (paths relative to the workspace file):

```json
{
  "folders": [
    {"name":"BE","path":"./project-be"},
    {"name":"FE","path":"./project-fe"},
    {"name":"SQL","path":"./project-sql"},
    {"name":"Terraform","path":"./project-terraform"}
  ]
}
```

Remove unselected folders, or mark included reference-only roots read-only using actual host permissions when supported. Do not open an unrelated parent folder containing credentials or other projects. CLI hosts do not require a `.code-workspace` file: launch from workflow home and add only approved extra directories using the host guide. Added directory access does not guarantee agent/skill/instruction discovery. If multi-root sessions are unsupported, use an approved local session/surface that can access all roots, or coordinated scoped sessions with handoffs. Do not pretend the main session can dispatch across roots.

## Repository map (record in workflow-home AGENTS.md)

| Alias | Path relative to home | Git root | Access | Allowed application paths |
|---|---|---|---|---|
| be | . | project-be | writable | confirmed |
| ui | ../project-fe | project-fe | writable | confirmed |
| sql | ../project-sql | project-sql | writable | confirmed |
| terraform | ../project-terraform | project-terraform | writable | confirmed |

Example only. Substitute confirmed paths and policies. Each included root's AGENTS.md records its local stack, scope, checks and link back to workflow home; reference-only roots need not be modified. Use unique names for each area; if multiple BE roots, use explicit aliases such as `be-orders`. For FE-only the FE root can be home. Do not require four repositories. For monorepos use directory scopes, not multiple Git operations.

## Daily coordination

The main agent reads home instructions and the target root's instructions before delegation. Confirm current root, HEAD, branch, dirty work, write scope and local checks per task. Define shared API/schema/infra contracts before dependent changes. Use parallel work only for independent write scopes and supported host dispatch. A worker receives its target root, allowed paths, contract and relevant instructions. Treat paths outside assigned root as read-only unless separately approved. Run commands from the explicitly assigned root (e.g. `git -C <root> status`); no accidental parent-folder commands.

Each changed Git root gets its own review, checks, approved branch and proposed MR; one ticket can link them. Separate implementation, merge and rollout order. Plan backward-compatible migrations/API changes and rollback requirements; never run production migrations or Terraform apply merely because code was generated. Integration verification must check the actual affected interaction, not just green local checks. Cross-root scope, dependency order, check status and merge dependencies belong in the shared plan/note.

## Optional integrations and permissions

### Approved services

Use only company-approved endpoints and authentication. Configure them at the appropriate user/workspace level through the IDE's native MCP interface; do not duplicate global connections in project files. Never commit access tokens or use unapproved external services. In the absence of an approved Jira/GitLab connection, work from the provided issue description and produce a local delivery summary.

| Integration | Usage |
|---|---|
| Jira | Read explicitly supplied tickets; add MR links only after approval |
| GitLab | Read project metadata, create approved MRs and inspect pipeline results |
| Internal knowledge | Search only when explicitly requested and allowed |
| Local code graph | Optional, if already approved and installed; live source is authoritative |

### Permissions

Use the IDE's native approval/sandbox controls, least-privilege credentials, protected branches and review policies. Markdown instructions alone cannot enforce a boundary. Require confirmation for network writes, commands affecting other systems, destructive actions and access to sensitive data. Exclude sensitive files from agent indexing where the host supports it; do not treat ignore files as security controls.
