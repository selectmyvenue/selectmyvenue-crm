const assert=require("node:assert/strict");
const {prepareAssignment}=require("../whatsapp-cloud-staging/prepare-assignment.cjs");
const {submitPrepared}=require("../whatsapp-cloud-staging/submit-prepared.cjs");
(async()=>{
 const prepared=prepareAssignment({enquiry:{id:1,mobile:"9876543210"},assignments:[{id:"a",enquiry_id:1,venue_id:"072729f0-3813-4fc0-9dd9-12b93a772235",assignment_status:"assigned",assigned_at:"2026-01-01"}],venues:[{id:"072729f0-3813-4fc0-9dd9-12b93a772235",venue_name:"Example Venue",address:"Example Road"}],publicVenueIds:["072729f0-3813-4fc0-9dd9-12b93a772235"],consent:{enquiry_id:1,phone:"9876543210",granted:true,granted_at:"2026-01-01"},now:Date.parse("2026-12-12")});
 assert(prepared.ok);
 const config={enabled:true,mode:"test",allowedTestRecipients:["919876543210"],apiVersion:"v27.0",phoneNumberId:"123456789",token:"mock-token"};
 let calls=0;
 const fetchImpl=async(url,opts)=>{calls++;assert.equal(url,"https://graph.facebook.com/v27.0/123456789/messages");assert.equal(opts.headers.Authorization,"Bearer mock-token");assert.equal(opts.redirect,"error");assert.equal(JSON.parse(opts.body).template.name,"smv_venue_assignment_v2");return {ok:true,status:200,json:async()=>({messages:[{id:"wamid.synthetic"}]})};};
 for(const patch of [{enabled:false},{mode:"production"},{allowedTestRecipients:[]},{apiVersion:"../../bad"},{phoneNumberId:"invalid"},{token:""}])assert.notEqual((await submitPrepared({prepared,config:{...config,...patch},fetchImpl})).status,"accepted");
 assert.equal((await submitPrepared({prepared:{ok:false},config,fetchImpl})).status,"blocked");
 assert.equal(calls,0);
 assert.deepEqual(await submitPrepared({prepared,config,fetchImpl}),{status:"accepted",messageId:"wamid.synthetic"});assert.equal(calls,1);
 const simulate=async(status,body)=>submitPrepared({prepared,config,fetchImpl:async()=>({ok:status===200,status,json:async()=>body})});
 assert.deepEqual(await simulate(400,{error:{code:132001,message:"sensitive"}}),{status:"rejected",providerCode:132001});
 for(const status of [200,408,429,500])assert.equal((await simulate(status,{})).status,"uncertain");
 let attempts=0;assert.equal((await submitPrepared({prepared,config,fetchImpl:async()=>{attempts++;throw Error("secret");}})).status,"uncertain");assert.equal(attempts,1);
 console.log("Staged Meta transport tests passed (mock only; no real API requests).");
})().catch(e=>{console.error(e);process.exitCode=1;});
