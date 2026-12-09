import { createClient } from "@supabase/supabase-js";

const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret=process.env.SUPABASE_SECRET_KEY;
const password=process.env.DEMO_PASSWORD;
const remoteOk=process.env.ALLOW_REMOTE_DEMO_SEED==="YES";
if(process.env.SEED_DEMO_USERS!=="YES")throw new Error("Set SEED_DEMO_USERS=YES to explicitly opt into demo user creation.");
if(!url||!secret||!password||password.length<12)throw new Error("Set the Supabase URL, SUPABASE_SECRET_KEY, and a DEMO_PASSWORD of at least 12 characters.");
const hostname=new URL(url).hostname;
if(!["127.0.0.0","localhost","kong"].includes(hostname)&&!remoteOk)throw new Error("Remote environment refused. Set ALLOW_REMOTE_DEMO_SEED=YES only after checking the target project.");
const supabase=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
const accounts=[
 {email:"admin@ruangrasa.local",name:"Admin Ruangrasa",role:"ADMIN",cafes:["senja-senja","ruang-pagi"]},
 {email:"staff@ruangrasa.local",name:"Staff Senja",role:"STAFF",cafes:["senja-senja"]},
 {email:"customer1@ruangrasa.local",name:"Dina Pratama",role:null,cafes:[]},
 {email:"customer2@ruangrasa.local",name:"Raka Wijaya",role:null,cafes:[]},
];
const {data:userPage,error:listError}=await supabase.auth.admin.listUsers({page:1,perPage:1000});
if(listError)throw listError;
const knownUsers=new Map(userPage.users.map(user=>[user.email,user]));
for(const account of accounts){
 let user=knownUsers.get(account.email);
 if(!user){const {data,error}=await supabase.auth.admin.createUser({email:account.email,password,email_confirm:true,user_metadata:{full_name:account.name}});if(error)throw error;user=data.user;knownUsers.set(account.email,user)}
 else {const {data,error}=await supabase.auth.admin.updateUserById(user.id,{password,user_metadata:{...user.user_metadata,full_name:account.name}});if(error)throw error;user=data.user}
 const {error:profileError}=await supabase.from("profiles").upsert({id:user.id,full_name:account.name},{onConflict:"id"});if(profileError)throw profileError;
 if(account.role){for(const slug of account.cafes){const {data:cafe,error:cafeError}=await supabase.from("cafes").select("id").eq("slug",slug).single();if(cafeError)throw cafeError;const {error}=await supabase.from("cafe_memberships").upsert({cafe_id:cafe.id,user_id:user.id,role:account.role},{onConflict:"cafe_id,user_id"});if(error)throw error}}
 console.info(`Ready ${account.role??"CUSTOMER"}: ${account.email}`);
}
console.info("Demo accounts use the configured DEMO_PASSWORD. Local development only.");
