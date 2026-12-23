import "dotenv/config";
import bcrypt from "bcryptjs";
import { MongoClient, ObjectId } from "mongodb";
const uri=process.env.MONGODB_URI, dbName=process.env.DB_NAME||"medora";
const email="demo.patient@medora.test", password=process.env.DEMO_PATIENT_PASSWORD||"Demo@1234";
if(!uri)throw new Error("MONGODB_URI is missing.");
if(password.length<8||!/[A-Z]/.test(password)||!/[a-z]/.test(password))throw new Error("DEMO_PATIENT_PASSWORD must contain 8+ characters, uppercase and lowercase letters.");
if(Buffer.byteLength(password,"utf8")>72)throw new Error("DEMO_PATIENT_PASSWORD must not exceed 72 UTF-8 bytes.");
async function main(){
 const client=new MongoClient(uri!);await client.connect();
 try{
  const users=client.db(dbName).collection("users"),existing=await users.findOne({email});
  if(existing){if(existing.role!=="PATIENT")throw new Error(email+" already exists with a non-Patient role.");console.log("Demo Patient exists; existing password was not changed.");return;}
  const now=new Date();
  await users.insertOne({_id:new ObjectId(),name:"Demo Patient",email,passwordHash:await bcrypt.hash(password,12),phone:"+8801700000000",bio:"Sample Patient account for Medora assignment evaluation.",avatarUrl:null,role:"PATIENT",accountStatus:"ACTIVE",emailVerifiedAt:now,createdAt:now,updatedAt:now,lastLoginAt:null});
  console.log("Demo Patient created: "+email);
 }finally{await client.close();}
}
main().catch(error=>{console.error("Demo Patient seed failed:",error);process.exitCode=1;});
