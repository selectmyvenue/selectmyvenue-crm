(function editor(schema) {
  'use strict';
  const by=id=>document.getElementById(id);
  const root=by('smvProfileEditor');
  const list=by('smvSpaceList');
  const form=by('venueForm');
  if(!root||!list||!form)return;
  const all=(node,selector)=>Array.from(node.querySelectorAll(selector));
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
  };
  // All customer-facing fields are optional. A blank is different from a confirmed zero.
  function controls(fields,data) {
    const grid=el('div','vp-fields');
    for(const [key,title,kind] of fields) {
      const numeric=['count','inr','percent'].includes(kind);
      const select=Array.isArray(kind);
      const label=el('label','vp-field');
      label.append(el('span','',title+(kind==='inr'?' (₹)':kind==='percent'?' (%)':'')));
      const field=el(select?'select':'input');
      field.dataset.field=key;
      if(select) {
        field.add(new Option('Not specified',''));
        for(const option of kind)field.add(new Option(option,option));
      } else if(numeric) {
        field.type='number';
        field.min=['seated','floating','area','minGuests'].includes(key)?'1':'0';
        field.max=kind==='percent'?'100':kind==='count'?'1000000':'1000000000';
        field.step=kind==='inr'?'0.01':'1';
        field.inputMode=kind==='inr'?'decimal':'numeric';
      } else if(kind==='time')field.type='time';
      else {
        field.type='text';
        field.placeholder=kind;
        field.maxLength=key==='name'?90:240;
        if(kind.length>25)label.classList.add('vp-wide');
      }
      field.value=data[key]??'';
      label.append(field);
      grid.append(label);
    }
    return grid;
  }
  function read(group) {
    const data={};
    for(const field of all(group,'[data-field]')){
      const value=field.value.trim();
      if(value!=='')data[field.dataset.field]=field.type==='number'?Number(value):value;
    }
    return data;
  }
  function update(){
    const cards=all(list,'.vp-space');
    by('smvSpaceCount').textContent=cards.length+' space'+(cards.length===1?'':'s');
    by('smvSpaceEmpty').hidden=cards.length>0;
    cards.forEach((card,i)=>{
      const data=read(card);
      card.querySelector('summary').textContent=[String(i+1).padStart(2,'0'),data.name||data.kind||'New space',data.name&&data.kind,data.seated&&data.seated+' seated',data.floating&&data.floating+' floating'].filter(Boolean).join(' · ');
    });
    all(root,'.vp-policy').forEach(group=>{
      const n=Object.keys(read(group)).length;
      group.querySelector('small').textContent=n?n+' added':'Optional';
    });
  }
  let removed;
function photoPicker(data){
  const wrap=el('div','vp-photo');
  const input=el('input');
  input.type='hidden';
  input.dataset.field='photo';
  input.value=data.photo||'';
  const button=el('button','',input.value?'Change space photo':'Choose gallery photo');
  button.type='button';
  const tray=el('div','vp-thumbs');
  tray.hidden=true;
  const clear=el('button','','Clear photo');
  clear.hidden=!input.value;
  clear.type='button';
  function select(url){
    input.value=url;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    button.textContent=url?'Change space photo':'Choose gallery photo';
    clear.hidden=!url;
    tray.hidden=true;
  }
  clear.onclick=()=>select('');
  button.onclick=()=>{
    tray.hidden=!tray.hidden;
    if(tray.hidden)return;
    tray.textContent='';
    const id=by('venueId').value;
    const photos=all(form,'#venueGalleryPreview .venue-gallery-item:not(.pending) img')
      .filter(img=>id&&img.src.includes('/'+id+'/gallery/'));
    if(!photos.length)tray.append(el('p','','Save the venue with gallery photos, then reopen Edit to choose a photo for this space.'));
    photos.forEach((img,i)=>{
      const option=el('button');
      option.type='button';
      option.setAttribute('aria-pressed',String(input.value===img.src));
      const thumb=el('img');
      thumb.src=img.src;
      thumb.alt='Gallery photo '+(i+1);
      option.append(thumb);
      option.onclick=()=>select(img.src);
      tray.append(option);
    });
  };
  wrap.append(input,button,clear,tray);
  return wrap;
}
  function addSpace(data={},open=true) {
    const card=el('details','vp-space');
    card.open=open;
    const remove=el('button','vp-remove','Remove space');
    remove.type='button';
    remove.addEventListener('click',()=>{
      removed={card,next:card.nextElementSibling};
      card.remove();
      by('smvUndoSpace').hidden=false;
      update();
    });
    card.append(el('summary'),controls(schema.space,data),photoPicker(data),remove);
    list.append(card);
    update();
    if(open)card.querySelector('[data-field="'+(data.kind?'name':'kind')+'"]').focus();
  }
  by('smvUndoSpace').onclick=()=>{
    if(removed)list.insertBefore(removed.card,removed.next?.parentNode===list?removed.next:null);
    removed=null;
    by('smvUndoSpace').hidden=true;
    update();
  };
  all(root,'[data-add-space]').forEach(btn=>btn.onclick=()=>addSpace({kind:btn.dataset.addSpace}));
  function reset(v) {
    const data=v?.public_profile_details||{};
    list.textContent='';
    by('smvPolicies').textContent='';
    removed=null;
    by('smvUndoSpace').hidden=true;
    for(const [name,fields] of schema.fields){
      const group=el('details','vp-policy');
      const header=el('summary','',name);
      header.append(el('small'));
      group.append(header,controls(fields,data));
      by('smvPolicies').append(group);
    }
    if(Array.isArray(data.spaces))data.spaces.forEach(space=>addSpace(space,false));
    by('smvVenueAreaFeatures').open=false;
    all(form,'.smv-match-details,.smv-optional-features').forEach(n=>n.open=false);
    form.closest('.venue-modal-card').scrollTop=0;
    update();
  }
  function focus(field){
    let ancestor=field.parentElement;
    while(ancestor&&ancestor!==form){if(ancestor.tagName==='DETAILS')ancestor.open=true;ancestor=ancestor.parentElement;}
    field.scrollIntoView({block:'center'});
    field.focus({preventScroll:true});
  }
  function validate(){
    for(const field of all(form,'#smvProfileEditor [data-field],#smvVenueAreaFeatures input[type=number],#venueRoomCount,#venueParkingCapacity,#venueCapacityMin,#venueCapacityMax,#venuePriceMin,#venuePriceMax')){
      if(!field.checkValidity()){
        focus(field);
        field.reportValidity();
        return false;
      }
    }
    for(const card of all(list,'.vp-space')){
      const s=read(card);
      if(!Object.keys(s).length)continue;
      if(!s.kind){
        focus(card.querySelector('select'));
        showToast('Select a space type or remove this space.','error');
        return false;
      }
    }
    return true;
  }
  function collect(){
    const data=read(by('smvPolicies'));
    const spaces=all(list,'.vp-space').map(read).filter(s=>s.kind);
    if(spaces.length)data.spaces=spaces;
    return data;
  }
  function sync(payload){
    const data=collect();
    payload.public_profile_details=data;
    const kinds=(data.spaces||[]).map(s=>s.kind);
    if(kinds.some(k=>['Indoor hall','Indoor + outdoor','Conference room','Boardroom','Ballroom'].includes(k)))payload.indoor_available=true;
    if(kinds.some(k=>['Terrace / rooftop','Lawn / garden','Outdoor space','Covered outdoor','Indoor + outdoor','Open area','Poolside','Courtyard'].includes(k))||Object.values(payload.area_features).some(a=>a.available))payload.outdoor_available=true;
    if(data.alcohol)payload.alcohol_allowed=!['Not allowed','Subject to approval'].includes(data.alcohol);
    if(data.catering){
      payload.outside_catering_allowed=['Outside vendors allowed','In-house or outside'].includes(data.catering);
      payload.catering_available=data.catering==='In-house only'||data.catering==='In-house or outside';
    }
    if(data.decor)payload.decoration_available=['In-house only','In-house or outside'].includes(data.decor);
    if(data.lunchVeg!=null||data.dinnerVeg!=null)payload.food_veg=true;
    if(data.lunchNonVeg!=null||data.dinnerNonVeg!=null)payload.food_non_veg=true;
    if(payload.parking_capacity>0)payload.parking_available=true;
  }
  root.addEventListener('input',update);
  root.addEventListener('change',update);
  all(form,'[data-jump]').forEach(btn=>btn.onclick=()=>{
    const target=by(btn.dataset.jump);
    if(target.tagName==='DETAILS')target.open=true;
    target.scrollIntoView({block:'start'});
  });
  all(form,'#smvVenueAreaFeatures input[type=number]').forEach(n=>n.oninput=()=>{if(n.value)by(n.id.replace('Capacity','')).checked=true;});
  window.SMVSpaceEditor={reset,validate,sync,collect};
  reset(null);
})({
  "fields": [
    [
      "Food & packages",
      [
        [
          "lunchVeg",
          "Veg lunch / person",
          "inr"
        ],
        [
          "lunchNonVeg",
          "Non-veg lunch / person",
          "inr"
        ],
        [
          "dinnerVeg",
          "Veg dinner / person",
          "inr"
        ],
        [
          "dinnerNonVeg",
          "Non-veg dinner / person",
          "inr"
        ],
        [
          "minGuests",
          "Minimum guarantee",
          "count"
        ],
        [
          "minSpend",
          "Minimum spend",
          "inr"
        ],
        [
          "tax",
          "Taxes",
          [
            "Included",
            "Extra",
            "Exempt"
          ]
        ],
        [
          "meals",
          "Menu options",
          "Jain, vegan, kids’ menu"
        ],
        [
          "package",
          "Package inclusions",
          "Menu, soft drinks, setup and service"
        ]
      ]
    ],
    [
      "Timings & entertainment",
      [
        [
          "day",
          "Day slot",
          "10 am – 4 pm"
        ],
        [
          "night",
          "Evening slot",
          "6 pm – midnight"
        ],
        [
          "musicEnd",
          "Music ends",
          "time"
        ],
        [
          "close",
          "Venue closes",
          "time"
        ],
        [
          "dj",
          "DJ policy",
          [
            "In-house only",
            "Outside vendors allowed",
            "In-house or outside",
            "Not available"
          ]
        ],
        [
          "live",
          "Live music",
          [
            "Allowed",
            "Not allowed",
            "With approval"
          ]
        ],
        [
          "late",
          "Overtime / hour",
          "inr"
        ],
        [
          "music",
          "Sound restrictions",
          "Outdoor music, volume and end times"
        ]
      ]
    ],
    [
      "Décor, catering & house rules",
      [
        [
          "decor",
          "Décor policy",
          [
            "In-house only",
            "Outside vendors allowed",
            "In-house or outside",
            "Not available"
          ]
        ],
        [
          "decorFrom",
          "Starting décor fee",
          "inr"
        ],
        [
          "catering",
          "Catering policy",
          [
            "In-house only",
            "Outside vendors allowed",
            "In-house or outside",
            "Not available"
          ]
        ],
        [
          "alcohol",
          "Alcohol policy",
          [
            "Not allowed",
            "Venue service only",
            "BYOB allowed",
            "Venue service or BYOB",
            "Subject to approval"
          ]
        ],
        [
          "corkage",
          "Corkage / bottle",
          "inr"
        ],
        [
          "ritual",
          "Havan / ceremonial fire",
          [
            "Allowed",
            "Not allowed",
            "With approval"
          ]
        ],
        [
          "baraat",
          "Baraat entry",
          [
            "Allowed",
            "Not allowed",
            "With approval"
          ]
        ],
        [
          "pets",
          "Pets",
          [
            "Allowed",
            "Not allowed",
            "With approval"
          ]
        ],
        [
          "rules",
          "Additional rules",
          "Setup access, vendors and venue restrictions"
        ]
      ]
    ],
    [
      "Rooms, access & transport",
      [
        [
          "roomPrice",
          "Room / night",
          "inr"
        ],
        [
          "freeRooms",
          "Complimentary rooms",
          "count"
        ],
        [
          "change",
          "Changing rooms",
          "count"
        ],
        [
          "valet",
          "Valet parking",
          [
            "Yes",
            "No",
            "On request",
            "Extra charge"
          ]
        ],
        [
          "parkingFee",
          "Parking terms",
          "Self-parking, fee or nearby parking"
        ],
        [
          "metro",
          "Nearest metro",
          "Station and route"
        ],
        [
          "landmark",
          "Landmark / entry",
          "Gate or arrival directions"
        ],
        [
          "access",
          "Accessibility",
          "Step-free route and accessible facilities"
        ],
        [
          "stay",
          "Stay details",
          "Room types, check-in and check-out"
        ]
      ]
    ],
    [
      "Booking & cancellation",
      [
        [
          "advance",
          "Advance payment",
          "percent"
        ],
        [
          "balance",
          "Balance due",
          "Before the event or on arrival"
        ],
        [
          "deposit",
          "Security deposit",
          "inr"
        ],
        [
          "methods",
          "Payment methods",
          "UPI, card, bank transfer"
        ],
        [
          "refund",
          "Cancellation & refund",
          "Refund terms and notice period"
        ],
        [
          "reschedule",
          "Date changes",
          "Rescheduling rules and charges"
        ],
        [
          "extras",
          "Other charges",
          "Electricity, cleaning, service or permits"
        ]
      ]
    ]
  ],
  "space": [
    [
      "kind",
      "Space type",
      [
        "Indoor hall",
        "Outdoor space",
        "Terrace / rooftop",
        "Lawn / garden",
        "Indoor + outdoor",
        "Covered outdoor",
        "Poolside",
        "Courtyard",
        "Open area",
        "Restaurant / lounge",
        "Conference room",
        "Boardroom",
        "Ballroom",
        "Other"
      ]
    ],
    [
      "name",
      "Space name",
      "e.g. Pearl Ballroom"
    ],
    [
      "seated",
      "Seated guests",
      "count"
    ],
    [
      "floating",
      "Floating guests",
      "count"
    ],
    [
      "area",
      "Size (sq ft)",
      "count"
    ],
    [
      "rent",
      "Rental / event",
      "inr"
    ],
    [
      "floor",
      "Level / floor",
      "Ground floor"
    ],
    [
      "ac",
      "Air conditioning",
      [
        "Yes",
        "No",
        "On request",
        "Extra charge"
      ]
    ],
    [
      "cover",
      "Weather backup",
      [
        "Indoor backup",
        "Covered space",
        "Tent on request",
        "No backup"
      ]
    ],
    [
      "layout",
      "Layouts / best suited for",
      "Classroom, cocktail or theatre"
    ],
    [
      "features",
      "Space highlights",
      "Stage, private entry or garden view"
    ]
  ],
  "amenities": [
    "DJ",
    "Dance Floor",
    "Bridal Room",
    "Stage",
    "Sound System",
    "LED Screen",
    "Pool",
    "Valet Parking",
    "Wi-Fi",
    "Air Conditioning",
    "Lift",
    "Power Backup",
    "Projector",
    "Conference Room",
    "Mehendi / Sangeet Space",
    "Wheelchair Access",
    "Accessible Washroom",
    "Ramp",
    "Green Room",
    "Kids’ Play Area",
    "Changing Room",
    "First Aid",
    "Baby Care Room",
    "Private Entrance",
    "Separate Dining Area",
    "Service Lift",
    "Breakout Rooms",
    "Microphones",
    "Video Conferencing",
    "Whiteboard",
    "Business Centre",
    "EV Charging",
    "Bus Parking",
    "Cloakroom",
    "Rain Backup",
    "Outdoor Seating",
    "Rooftop",
    "Mandap",
    "Live Counters",
    "Buffet",
    "Sit-down Dining",
    "Jain Food",
    "Vegan Menu",
    "In-house Kitchen",
    "Soundproof Hall",
    "Dedicated Event Manager"
  ]
});
