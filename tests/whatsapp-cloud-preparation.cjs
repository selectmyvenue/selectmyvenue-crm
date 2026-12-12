const assert=require("node:assert/strict");
const {prepareAssignment}=require("../whatsapp-cloud-staging/prepare-assignment.cjs");
const e={id:1,mobile:"9876543210"};
const consent={enquiry_id:1,phone:"919876543210",granted:true,granted_at:"2026-01-01T00:00:00Z"};
const assignments=[{id:"a",enquiry_id:1,venue_id:"072729f0-3813-4fc0-9dd9-12b93a772235",assignment_status:"assigned",assigned_at:"2026-12-10T00:00:00Z"},{id:"b",enquiry_id:1,venue_id:"x",assignment_status:"cancelled",assigned_at:"2026-12-10T00:00:00Z"},{id:"c",enquiry_id:2,venue_id:"x",assignment_status:"assigned",assigned_at:"2026-12-10T00:00:00Z"}];
const venues=[{id:"072729f0-3813-4fc0-9dd9-12b93a772235",venue_name:"Example Hall",address:"10 Example Road",area:"Lajpat Nagar",city:"Delhi",pincode:"110024"},{id:"x",venue_name:"Do not include",address:"Other Road"}];
const input={enquiry:e,consent,assignments,venues,publicVenueIds:["072729f0-3813-4fc0-9dd9-12b93a772235"],now:Date.parse("2026-12-12T00:00:00Z")};
const msg=prepareAssignment(input);assert(msg.ok);assert.equal(msg.payload.to,"919876543210");assert.equal(msg.payload.template.components[0].parameters[0].text,"https://selectmyvenue.com/venue.html?id=072729f0-3813-4fc0-9dd9-12b93a772235");assert.equal(prepareAssignment({...input,assignments:[...assignments].reverse()}).eventKey,msg.eventKey);
for(const patch of [{consent:null},{consent:{...consent,revoked_at:"2026-12-11"}},{consent:{...consent,phone:"9999999999"}},{enquiry:{...e,mobile:"123"}},{assignments:[]}])assert.equal(prepareAssignment({...input,...patch}).ok,false);
assert(prepareAssignment({...input,venues:[]}).ok); // Public profile IDs, not stored addresses, determine eligibility.
assert.equal(prepareAssignment({...input,publicVenueIds:[]}).reason,"public_profile_required");
const second="2ca7f0d4-2b46-473f-a733-1a703ce78aa2";
const multi=prepareAssignment({...input,assignments:[assignments[0],{...assignments[0],id:"second",venue_id:second}],venues:[...venues,{id:second,venue_name:"Second Hall",address:"Second Road"}],publicVenueIds:[...input.publicVenueIds,second]});
assert(multi.ok);assert(multi.payload.template.components[0].parameters[0].text.includes("https://selectmyvenue.com/venue.html?id="+second));assert(multi.payload.template.components[0].parameters[0].text.includes("https://selectmyvenue.com/venue.html?id="+input.publicVenueIds[0]));
assert.notEqual(prepareAssignment({...input,assignments:[{...assignments[0],assigned_at:"2026-12-11T00:00:00Z"}]}).eventKey,msg.eventKey);
console.log("WhatsApp assignment payload preparation tests passed; no network or live messages.");
