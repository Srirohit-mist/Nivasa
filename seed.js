/**
 * Nivasa — Supabase Seed Script
 * Run AFTER creating tables via schema.sql in Supabase SQL Editor.
 * Usage: node seed.js
 */
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supa = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const listings = [
  {
    title:'Sunrise Heights 2BHK', locality:'Gachibowli',
    address:'Plot 12, Sunrise Heights, Gachibowli, Hyderabad 500032',
    type:'Apartment', bhk:2, furnishing:'Furnished',
    rent:28000, maintenance:2000, parking:1000, deposit:100000, brokerage:28000, one_time_fees:3000, utilities_est:3000, commute_mins:35,
    amenities:['WiFi','Gym','Lift','Parking','Power Backup','CCTV'],
    reconfirmed_on:'2026-10-10', photo_count:6,
    photo_urls:['https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=800&q=80'],
    verification:'Verified on 2026-10-10',
    description:'Bright east-facing corner flat on the 4th floor of a well-maintained society. Modular kitchen, premium fittings, 24x7 security and power backup. Walking distance to Gachibowli Metro.',
    carpet_area:1050, floor_num:4, total_floors:10, facing:'East', age_years:3,
    society:'Sunrise Heights Residency', available_from:'2026-11-01',
    owner_name:'Venkat Rao', owner_phone:'+919876543210',
    rating:4.3, review_count:18,
    reviews:[{name:'Rahul M.',rating:5,date:'Sep 2026',text:'Great location, landlord is very responsive.'},{name:'Priya S.',rating:4,date:'Aug 2026',text:'Good apartment, natural light is excellent.'}],
    nearby_places:[{name:'DLF CyberCity',type:'office',dist:2.1,icon:'🏢'},{name:'Inorbit Mall',type:'mall',dist:3.5,icon:'🛍️'},{name:'Gachibowli Metro',type:'metro',dist:1.2,icon:'🚇'}],
    price_trend:[24000,25000,26000,26500,27000,28000],
    tags:['Corner Unit','Metro Nearby','Ready to Move'],
  },
  {
    title:'Green Nest 1BHK', locality:'Kondapur',
    address:'Plot 4A, Green Nest Apts, Kondapur Main Rd, Hyderabad 500084',
    type:'Apartment', bhk:1, furnishing:'Semi-furnished',
    rent:16000, maintenance:1000, parking:0, deposit:32000, brokerage:0, one_time_fees:0, utilities_est:2500, commute_mins:50,
    amenities:['WiFi','Lift','Water 24x7','Power Backup'],
    reconfirmed_on:'2026-10-12', photo_count:4,
    photo_urls:['https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=800&q=80'],
    verification:'Not yet verified',
    description:'Quiet 1BHK on a calm residential street. Close to the bus stop. Perfect for single working professionals.',
    carpet_area:620, floor_num:2, total_floors:5, facing:'West', age_years:6,
    society:'Green Nest Apartments', available_from:'2026-10-25',
    owner_name:'Suresh K.', owner_phone:'+919867452310',
    rating:3.9, review_count:7,
    reviews:[{name:'Kavya R.',rating:4,date:'Sep 2026',text:'Nice quiet neighbourhood. No brokerage was a big plus.'}],
    nearby_places:[{name:'Kondapur Bus Stop',type:'transit',dist:0.3,icon:'🚌'},{name:'Forum Sujana Mall',type:'mall',dist:2.2,icon:'🛍️'}],
    price_trend:[14000,14500,15000,15000,15500,16000],
    tags:['No Brokerage','Owner Direct','Quiet Area'],
  },
  {
    title:'Scholars PG — Triple Sharing', locality:'Gachibowli',
    address:'Lane 3, Scholars Colony, Gachibowli, Hyderabad 500032',
    type:'PG', bhk:1, furnishing:'Furnished',
    rent:9000, maintenance:0, parking:0, deposit:9000, brokerage:0, one_time_fees:1000, utilities_est:1500, commute_mins:20,
    amenities:['WiFi','Meals','Laundry','CCTV','Water 24x7','Housekeeping'],
    reconfirmed_on:'2026-08-01', photo_count:3,
    photo_urls:['https://images.unsplash.com/photo-1567767822049-81b040c5d4f4?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80'],
    verification:'Not yet verified',
    description:'Student-friendly PG with 3 meals included. Housekeeping 6 days a week. WiFi 100 Mbps.',
    carpet_area:180, floor_num:1, total_floors:3, facing:'North', age_years:5,
    society:'Scholars PG Homes', available_from:'2026-10-20',
    owner_name:'Lakshmi V.', owner_phone:'+919876543220',
    rating:4.0, review_count:32,
    reviews:[{name:'Arjun T.',rating:4,date:'Oct 2026',text:'Food is decent. Good for students.'}],
    nearby_places:[{name:'Gachibowli Main Rd',type:'transit',dist:0.2,icon:'🚌'},{name:'DLF CyberCity',type:'office',dist:2.5,icon:'🏢'}],
    price_trend:[8000,8000,8500,8500,9000,9000],
    tags:['3 Meals Included','Student Friendly','No Brokerage'],
  },
  {
    title:'Lakeview Residency 2BHK', locality:'Madhapur',
    address:'Survey 88, Lakeview Rd, Madhapur, Hyderabad 500081',
    type:'Apartment', bhk:2, furnishing:'Semi-furnished',
    rent:45000, maintenance:3000, parking:1500, deposit:null, brokerage:45000, one_time_fees:0, utilities_est:3500, commute_mins:25,
    amenities:['WiFi','Gym','Lift','Pool','Clubhouse','Power Backup','CCTV'],
    reconfirmed_on:'2026-10-14', photo_count:0,
    photo_urls:['https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=800&q=80'],
    verification:'Not yet verified',
    description:'Premium 2BHK in a gated community adjacent to Durgam Cheruvu lake.',
    carpet_area:1200, floor_num:7, total_floors:14, facing:'North-East', age_years:2,
    society:'Lakeview Residency', available_from:'2026-12-01',
    owner_name:'Ramesh B.', owner_phone:'+919878654321',
    rating:4.1, review_count:12,
    reviews:[{name:'Anand R.',rating:4,date:'Sep 2026',text:'Great amenities. Pool is well-maintained.'}],
    nearby_places:[{name:'Durgam Cheruvu',type:'recreation',dist:0.5,icon:'🏞️'},{name:'HITEC City Metro',type:'metro',dist:1.8,icon:'🚇'}],
    price_trend:[40000,41000,42000,43000,44000,45000],
    tags:['Pool','Lake View','Gated Community'],
  },
  {
    title:'Cozy Corner 1BHK', locality:'Kondapur',
    address:'Plot 4B, Kondapur Main Rd, Hyderabad 500084',
    type:'Apartment', bhk:1, furnishing:'Furnished',
    rent:25000, maintenance:1000, parking:0, deposit:50000, brokerage:25000, one_time_fees:2000, utilities_est:2500, commute_mins:48,
    amenities:['WiFi','Lift','Power Backup'],
    reconfirmed_on:'2026-10-09', photo_count:5,
    photo_urls:['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1560185893-a55b54b4a3c8?auto=format&fit=crop&w=800&q=80'],
    verification:'Not yet verified',
    description:'Fully furnished 1BHK, ready to move in. Modular kitchen with appliances.',
    carpet_area:580, floor_num:3, total_floors:6, facing:'South', age_years:4,
    society:'Kondapur Heights', available_from:'2026-10-22',
    owner_name:'Sanjay M.', owner_phone:'+919867543210',
    rating:3.8, review_count:9,
    reviews:[{name:'Divya T.',rating:4,date:'Aug 2026',text:'Fully furnished as advertised.'}],
    nearby_places:[{name:'Kondapur Bus Stop',type:'transit',dist:0.5,icon:'🚌'}],
    price_trend:[22000,23000,23000,24000,24500,25000],
    tags:['Fully Furnished','Ready to Move','Appliances Included'],
  },
  {
    title:'Lotus Villa 3BHK', locality:'Miyapur',
    address:'Villa 21, Lotus Enclave, Miyapur, Hyderabad 500049',
    type:'Villa', bhk:3, furnishing:'Unfurnished',
    rent:22000, maintenance:500, parking:0, deposit:66000, brokerage:0, one_time_fees:0, utilities_est:2000, commute_mins:70,
    amenities:['Parking','Garden','Water 24x7'],
    reconfirmed_on:'2026-10-01', photo_count:7,
    photo_urls:['https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1595526051261-9a64c1f1ac9d?auto=format&fit=crop&w=800&q=80'],
    verification:'Verified on 2026-10-01',
    description:'Spacious independent 3BHK villa with a private garden. Great for families. No brokerage.',
    carpet_area:1800, floor_num:1, total_floors:2, facing:'East', age_years:8,
    society:'Lotus Enclave', available_from:'2026-11-15',
    owner_name:'Krishnamurthy P.', owner_phone:'+919897654321',
    rating:4.5, review_count:6,
    reviews:[{name:'Ravi K.',rating:5,date:'Oct 2026',text:'Excellent villa for family.'}],
    nearby_places:[{name:'Miyapur Metro',type:'metro',dist:0.8,icon:'🚇'},{name:'Miyapur Market',type:'grocery',dist:0.5,icon:'🛒'}],
    price_trend:[20000,20000,21000,21000,22000,22000],
    tags:['Private Garden','No Brokerage','Family Home','Independent Villa'],
  },
  {
    title:'Skyline Studio', locality:'HITEC City',
    address:'Tower B, Skyline Apts, HITEC City, Hyderabad 500081',
    type:'Apartment', bhk:1, furnishing:'Furnished',
    rent:18000, maintenance:1500, parking:0, deposit:54000, brokerage:18000, one_time_fees:2000, utilities_est:2000, commute_mins:10,
    amenities:['WiFi','Gym','Lift','Power Backup','CCTV','Concierge'],
    reconfirmed_on:'2026-10-15', photo_count:8,
    photo_urls:['https://images.unsplash.com/photo-1536376072261-38c75010e6c9?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80'],
    verification:'Verified on 2026-10-15',
    description:'Premium studio in the heart of HITEC City. 10-minute walk to Cyber Towers.',
    carpet_area:420, floor_num:8, total_floors:20, facing:'North', age_years:2,
    society:'Skyline Corporate Suites', available_from:'2026-11-01',
    owner_name:'Aparna G.', owner_phone:'+919867432109',
    rating:4.4, review_count:24,
    reviews:[{name:'Vikram N.',rating:5,date:'Oct 2026',text:'Unbeatable location if you work in HITEC City.'}],
    nearby_places:[{name:'Cyber Towers',type:'office',dist:0.5,icon:'🏢'},{name:'HITEC City Metro',type:'metro',dist:0.8,icon:'🚇'}],
    price_trend:[15000,16000,16000,17000,17500,18000],
    tags:['Walk to Office','Smart Home','Premium Building'],
  },
  {
    title:'Pearl Residency 2BHK', locality:'Banjara Hills',
    address:'Road No. 12, Pearl Towers, Banjara Hills, Hyderabad 500034',
    type:'Apartment', bhk:2, furnishing:'Furnished',
    rent:52000, maintenance:4000, parking:2000, deposit:156000, brokerage:52000, one_time_fees:5000, utilities_est:4500, commute_mins:30,
    amenities:['WiFi','Gym','Pool','Lift','Valet Parking','Concierge','CCTV','Power Backup'],
    reconfirmed_on:'2026-10-13', photo_count:12,
    photo_urls:['https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=800&q=80'],
    verification:'Verified on 2026-10-13',
    description:'Luxury 2BHK in Banjara Hills. Premium Italian marble flooring, Bosch appliances.',
    carpet_area:1350, floor_num:12, total_floors:18, facing:'South-East', age_years:1,
    society:'Pearl Residency Tower', available_from:'2026-11-01',
    owner_name:'Prakash R.', owner_phone:'+919876521430',
    rating:4.6, review_count:8,
    reviews:[{name:'James W.',rating:5,date:'Oct 2026',text:'Excellent property. Concierge service is outstanding.'}],
    nearby_places:[{name:'GVK One Mall',type:'mall',dist:1.5,icon:'🛍️'},{name:'Care Hospital',type:'hospital',dist:1.2,icon:'🏥'}],
    price_trend:[46000,48000,49000,50000,51000,52000],
    tags:['Luxury','Expat Friendly','Italian Marble'],
  },
  {
    title:'Urban Nest 1BHK', locality:'Kukatpally',
    address:'Phase 3, KPHB Colony, Kukatpally, Hyderabad 500072',
    type:'Apartment', bhk:1, furnishing:'Semi-furnished',
    rent:12000, maintenance:800, parking:0, deposit:24000, brokerage:0, one_time_fees:0, utilities_est:2000, commute_mins:40,
    amenities:['Water 24x7','Power Backup','Lift'],
    reconfirmed_on:'2026-10-11', photo_count:3,
    photo_urls:['https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=800&q=80'],
    verification:'Not yet verified',
    description:'Affordable 1BHK in KPHB Colony. Semi-furnished with basic furniture.',
    carpet_area:550, floor_num:1, total_floors:4, facing:'West', age_years:10,
    society:'KPHB Residency', available_from:'2026-10-28',
    owner_name:'Naidu V.', owner_phone:'+919867234510',
    rating:3.6, review_count:11,
    reviews:[{name:'Raju M.',rating:4,date:'Sep 2026',text:'Best value in Kukatpally. No brokerage is a big win.'}],
    nearby_places:[{name:'KPHB Metro',type:'metro',dist:0.5,icon:'🚇'},{name:'Kukatpally Market',type:'grocery',dist:0.3,icon:'🛒'}],
    price_trend:[10000,10500,11000,11500,12000,12000],
    tags:['No Brokerage','Budget Friendly','Metro Nearby'],
  },
  {
    title:'Garden View 3BHK', locality:'Jubilee Hills',
    address:'Road 44, Garden Hills Apts, Jubilee Hills, Hyderabad 500033',
    type:'Apartment', bhk:3, furnishing:'Furnished',
    rent:65000, maintenance:5000, parking:2500, deposit:195000, brokerage:65000, one_time_fees:8000, utilities_est:5000, commute_mins:35,
    amenities:['WiFi','Gym','Pool','Lift','Terrace Garden','Power Backup','CCTV','Jogging Track'],
    reconfirmed_on:'2026-10-16', photo_count:15,
    photo_urls:['https://images.unsplash.com/photo-1595526051261-9a64c1f1ac9d?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=800&q=80'],
    verification:'Verified on 2026-10-16',
    description:'Premium 3BHK in Jubilee Hills with panoramic city views. Terrace garden exclusive.',
    carpet_area:1900, floor_num:15, total_floors:20, facing:'East', age_years:2,
    society:'Garden View Towers', available_from:'2026-12-01',
    owner_name:'Ravi Shankar A.', owner_phone:'+919876543211',
    rating:4.7, review_count:5,
    reviews:[{name:'Pooja A.',rating:5,date:'Oct 2026',text:'Absolutely stunning property.'}],
    nearby_places:[{name:'Film Nagar',type:'landmark',dist:1.5,icon:'🎬'},{name:'PVR Cinemas',type:'recreation',dist:2.5,icon:'🎬'}],
    price_trend:[55000,58000,60000,62000,63000,65000],
    tags:['Terrace Garden','City View','Premium','3BHK'],
  },
  {
    title:'Student Comfort PG', locality:'Ameerpet',
    address:'Lane 7, Ameerpet X Rd, Hyderabad 500016',
    type:'PG', bhk:1, furnishing:'Furnished',
    rent:7500, maintenance:0, parking:0, deposit:7500, brokerage:0, one_time_fees:500, utilities_est:1000, commute_mins:15,
    amenities:['WiFi','Meals','Laundry','CCTV','Reading Room','Housekeeping'],
    reconfirmed_on:'2026-10-08', photo_count:5,
    photo_urls:['https://images.unsplash.com/photo-1567767822049-81b040c5d4f4?auto=format&fit=crop&w=800&q=80'],
    verification:'Verified on 2026-10-08',
    description:'Budget PG near Ameerpet Metro. Popular among IT training students. 2 meals/day included.',
    carpet_area:150, floor_num:2, total_floors:4, facing:'North', age_years:7,
    society:'Student Comfort PG', available_from:'2026-10-20',
    owner_name:'Shanthi B.', owner_phone:'+919867543211',
    rating:4.1, review_count:45,
    reviews:[{name:'Akash T.',rating:4,date:'Oct 2026',text:'Good for students. Metro is literally outside.'},{name:'Sonia K.',rating:4,date:'Sep 2026',text:'Safe for girls. Warden is strict but caring.'}],
    nearby_places:[{name:'Ameerpet Metro',type:'metro',dist:0.2,icon:'🚇'},{name:'NIMS Hospital',type:'hospital',dist:2.5,icon:'🏥'}],
    price_trend:[7000,7000,7000,7500,7500,7500],
    tags:['Meals Included','Metro Walkable','Student Friendly'],
  },
  {
    title:'Serene Heights 2BHK', locality:'Manikonda',
    address:'Plot 8, Serene Enclave, Manikonda, Hyderabad 500089',
    type:'Apartment', bhk:2, furnishing:'Unfurnished',
    rent:20000, maintenance:1500, parking:500, deposit:60000, brokerage:0, one_time_fees:0, utilities_est:2500, commute_mins:40,
    amenities:['Lift','Water 24x7','Power Backup','CCTV','Parking'],
    reconfirmed_on:'2026-10-16', photo_count:5,
    photo_urls:['https://images.unsplash.com/photo-1560185893-a55b54b4a3c8?auto=format&fit=crop&w=800&q=80','https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=800&q=80'],
    verification:'Verified on 2026-10-16',
    description:'Spacious unfurnished 2BHK in a peaceful gated community near Manikonda. No brokerage.',
    carpet_area:980, floor_num:3, total_floors:7, facing:'East', age_years:5,
    society:'Serene Heights', available_from:'2026-11-10',
    owner_name:'Madhuri T.', owner_phone:'+919867654321',
    rating:4.2, review_count:14,
    reviews:[{name:'Charan B.',rating:4,date:'Oct 2026',text:'Good value 2BHK with no brokerage.'},{name:'Rashmi P.',rating:4,date:'Sep 2026',text:'Peaceful area. Good for families.'}],
    nearby_places:[{name:'Manikonda Market',type:'grocery',dist:0.6,icon:'🛒'},{name:'DLF CyberCity',type:'office',dist:6.0,icon:'🏢'}],
    price_trend:[18000,18000,19000,19000,20000,20000],
    tags:['No Brokerage','Gated Community','Family Home'],
  },
];

async function seed() {
  console.log('🌱 Seeding Nivasa listings to Supabase...\n');

  // Check if listings table exists and is empty
  const { data: existing, error: checkErr } = await supa.from('listings').select('id').limit(1);
  if (checkErr) {
    console.error('❌ Cannot connect to listings table. Have you run schema.sql?');
    console.error('   Error:', checkErr.message);
    process.exit(1);
  }

  if (existing && existing.length > 0) {
    console.log(`⚠️  listings table already has data (${existing.length}+ rows). Skipping seed.`);
    console.log('   To re-seed, run: DELETE FROM listings; in Supabase SQL editor first.\n');
    return;
  }

  const { data, error } = await supa.from('listings').insert(listings).select('id, title');
  if (error) {
    console.error('❌ Seed failed:', error.message);
    process.exit(1);
  }

  console.log(`✅ Seeded ${data.length} listings:\n`);
  data.forEach(l => console.log(`   [${l.id}] ${l.title}`));
  console.log('\n🎉 Done! Start the server with: node server.js\n');
}

seed();
