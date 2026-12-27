const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const dashboard = fs.readFileSync(path.join(root, "dashboard.html"), "utf8");
const js = fs.readFileSync(path.join(root, "smv-growth-quality-centre.js"), "utf8");
const css = fs.readFileSync(path.join(root, "smv-growth-quality-centre.css"), "utf8");
assert.match(dashboard, /smv-growth-quality-centre\.js/);
assert.match(dashboard, /smv-growth-quality-centre\.css/);
assert.match(js, /document\.body\.appendChild\(section\)/);
assert.match(js, /from\("customer_enquiries"\)\.select/);
assert.match(js, /from\("venues"\)\.select/);
assert.match(js, /from\("venue_enquiry_assignments"\)\.select/);
assert.doesNotMatch(js, /\.insert\s*\(|\.update\s*\(|\.upsert\s*\(|\.delete\s*\(/);
assert.doesNotMatch(js, /customer_enquiries[^\n]{0,160}\.(insert|update|upsert|delete)\s*\(/);
assert.doesNotMatch(js, /\.remove\s*\(|insertBefore\s*\(/);
assert.doesNotMatch(css, /\.crm-main|#leadManagementSection|#leadManagementBtn|#leadsTableBody/);
assert.match(js, /No enquiry, venue, partner, employee, billing or permission records are created, updated or deleted/);
console.log("SMV Growth & Quality Centre safety contracts passed.");

// Exercise the priority algorithm with mock records only; IST day boundary matters.
const vm = require("node:vm");
const ctx={window:{},document:{readyState:"loading",addEventListener(){}},Intl,Date,console};
vm.runInNewContext(js,ctx);
const build=ctx.window.SMVGrowthQualityCentre.buildRecoveryQueue;
const now=Date.parse("2026-12-27T19:00:00Z"); // 28 Dec 00:30 IST
const row=(id,status,event_date,extra={})=>({id,status,event_date,created_at:"2026-12-25T12:00:00Z",...extra});
const rows=[row("closed","not-interested","2027-01-01"),row("past","interested","2026-12-27"),row("stale","detail-shared",null,{created_at:"2026-10-01T00:00:00Z"}),row("booked","booked","2027-01-03"),row("unknown","new",null),row("urgent","detail-shared","2026-12-28"),row("hot","interested","2027-02-01"),row("due","contacted","2027-02-01",{follow_up_at:"2026-12-27T12:00:00Z"}),row("later","detail-shared","2027-02-02"),row("unmapped","unmapped","2027-01-01")];
const result=build(rows,now);
assert.deepEqual(Array.from(result,r=>r.lead.id),["due","urgent","hot","unknown","later"]);
assert.equal(result[1].days,0);assert.equal(result[1].urgent,true);assert.equal(result[0].dueNow,true);
assert.equal(result[2].highIntent,true);assert.equal(result[3].days,null);assert.match(result[3].action,/Confirm event date/);
assert.match(js,/data-gq-lead/);assert.match(js,/Revenue Recovery/);assert.match(js,/not-interested and past-event enquiries are excluded/);
console.log("SMV Revenue Recovery: status exclusion, IST date cutoff, priority, overdue and recent-undated records passed.");
