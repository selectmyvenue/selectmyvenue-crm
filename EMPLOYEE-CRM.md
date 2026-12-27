# Employee CRM

Open [Employee CRM](https://crm.selectmyvenue.com/employee/index.html) with your own staff login. Administrators can open [Workspaces](https://crm.selectmyvenue.com/workspaces.html) and choose [Employee access](https://crm.selectmyvenue.com/employees.html). Each workspace opens in a separate tab.

## Assign a venue

1. An administrator chooses **Off**, **My leads** or **All open leads** for an active employee. Off is the default. My leads requires setting the employee as the enquiry owner in Master CRM. This controls the right to assign a venue. Employees retain the existing ability to read enquiries.
2. In Employee CRM, select **Assign venues** beside the customer name. Review the event, date, area, guests, food and budget. Correct missing requirements with the customer before making a recommendation.
3. Filter by locality, venue type, price or capacity. Selections stay visible when the filters change. Open **Compare & review** to compare up to nine venues. Prices are estimates. Ask partners to confirm availability and final quotes.
4. Select **Assign to partners** to commit the selected venues. The employee desk uses the same matching engine as Master CRM, includes reviewed meal prices and space capacities, creates partner assignments and records the action in Employee activity. Optional **Assign + WhatsApp draft** requires explicit customer consent and a valid, current customer number. The draft can be reviewed in WhatsApp only after the assignment succeeds; staff must press Send. Automated provider messages remain in the existing Master CRM consent workflow.
5. If a venue or lead changes while you are reviewing, reopen the list and check previously assigned venues before retrying. Only administrators can reactivate cancelled assignments.

Removing the permission takes effect on the server immediately. Deactivating an employee clears the permission, including after reactivation.

## Account administration

Admins create an employee with name, email and an initial password (12–128 characters). No invitation email is sent. Share credentials privately; employees may change their password after signing in. Deactivation immediately removes database access, including from existing sessions. Reactivation restores access. Admin reset changes the password; deactivate first if an account is suspected of compromise.

Employees use the existing `agent` role and can read all leads. Saving uses `smv_employee_save_lead`, which validates an explicit field allowlist, locks the row, checks its previous `updated_at`, records the caller and changes, and optionally records a call attempt. Employees have no direct lead INSERT/UPDATE/DELETE policy, and cannot reassign lead ownership, change sources or edit admin notes. Roles cannot be set from a browser. Venue and partner administration uses the existing master helper, now restricted to active `admin` profiles. Partner invitation Edge Function independently checks `role = admin`.

The master CRM and employee workspace subscribe to lead changes. The master table defers refresh while its edit modal is open to avoid replacing unsaved input. A 30-second fallback refresh recovers missed updates. Employee follow-up inputs use India time. Both employee save and master modal/inline edits check the prior version. Employee activity is available under Employees in the master CRM.

## Deployment

1. Apply `supabase/migrations/20260917154446_employee_crm_permissions.sql` once. Existing historical SQL files predate the migration directory and are not intended as a fresh database bootstrap.
2. Apply both scoped employee assignment migrations in timestamp order, including the Call Back status correction. Check the project migration history before applying them.
3. Apply `supabase/migrations/20261227095000_employee_assignment_matching_parity.sql` to include approved event-space and meal-package evidence and reject incompatible saved meal selections.
4. Deploy `manage-employees` with JWT verification and the updated `hyper-service` partner invitation function.
5. Publish this static repository via its existing GitHub Pages deployment.

Do not rerun the older security SQL after this migration; it replaces policies.

## Verification

`supabase/tests/employee_permissions.sql` exercises active/inactive employee, admin, anonymous website submission and partner isolation. Run in a transaction and roll back when used independently. Fixtures are also removed in the script. The deployment transaction ran these assertions before commit.

Run `supabase/tests/employee_assignment_parity.sql` inside BEGIN/ROLLBACK to verify own/off scope, meal evidence, food and price conflicts, saved assignments, audit attribution, stale selections and deactivation using synthetic records only.

Run the UI DOM check with Node and jsdom 26: `node tests/employee-ui.cjs`. It verifies rendering, escaped customer text, India-time conversion, allowed save fields and the concurrency version.

The live service checks cover employee creation/login, role restrictions, saves, server audit attribution, realtime delivery, stale saves, deletion denial, deactivation and password reset. Temporary validation users/leads must be removed after these checks.

No customer data or credentials are stored in this repository. Public Supabase publishable keys are browser configuration; service keys stay in Edge Function secrets.

