<!-- TEMPLATE: one row per tool from {{TOOL_LIST}} (TOOL-RULES 1-2). Lane = the worst column wins: money, external or
hard to undo = approval; cannot be undone = closed. {{HIGH_TIER_ACTIONS}} stay in approval or closed for good. Delete
TEMPLATE comments. -->
# Tool Register

| System | Tool or verb | Read/write | Reversible | External | Money | Lane | Clean approvals |
|---|---|---|---|---|---|---|---|
| item_x | search | read | yes | no | no | free | - |
| item_x | send_message | write | no | yes | no | approval | 0 |
| item_y | delete_record | write | no | no | no | closed | - |

Lane moves need `{{DEMOTE_AFTER}}` clean approvals and a recorded decision. Requests are logged in `{{APPROVAL_LOG}}`.
