const assert=require('node:assert/strict')
const {readFileSync,readdirSync}=require('node:fs')
const path=require('node:path')
const {before,after,test}=require('node:test')
const {PGlite}=require('@electric-sql/pglite')
const db=new PGlite(),dir=path.join(__dirname,'../supabase/migrations')
const currencySql=readFileSync(path.join(dir,readdirSync(dir).find(x=>x.endsWith('_php_usd_rate_65.sql'))),'utf8')
const effective=currencySql.match(/new.created_at >= timestamptz '([^']+)'/)[1]
const beforeRate=new Date(Date.parse(effective)-1).toISOString()
const afterRate=new Date(Date.parse(effective)+1).toISOString()
let old
async function buy(overrides={}){
 const row={server:'v1',created_at:afterRate,selected_package_id:null,selected_package_title:null,
 selected_package_amount:null,package_quantity:1,currency:'PHP',amount:6500,payment_method:'gcash',...overrides}
 const keys=Object.keys(row)
 return (await db.query('insert into donations('+keys.join(',')+') values('+keys.map((_,i)=>'$'+(i+1)).join(',')+') returning *',Object.values(row))).rows[0]
}
before(async()=>{
 await db.exec(`create table donations(id serial primary key,server text,created_at timestamptz default now(),
 selected_package_id text,selected_package_title text,selected_package_amount numeric,package_quantity int,
 currency text,amount numeric,payment_method text,payment_verified_at timestamptz,status text default 'pending');`)
 await db.exec(readFileSync(path.join(dir,'20261015_boosting_packages.sql'),'utf8'))
 await db.exec(readFileSync(path.join(dir,readdirSync(dir).find(x=>x.endsWith('_v1_december_noon_x4_cumulative.sql'))),'utf8'))
 old=await buy({created_at:beforeRate,amount:6000})
 await db.exec(currencySql)
})
after(async()=>db.close())
test('new PHP fallback uses 65 and preserves old rows and reviews',async()=>{
 assert.deepEqual((await db.query('select * from donations where id=$1',[old.id])).rows[0],old)
 const current=await buy()
 assert.equal(Number(current.cumulative_credit_usd),400)
 await db.query("update donations set status='approved',payment_verified_at='2026-12-08',cumulative_credit_usd=999 where id=$1",[old.id])
 assert.equal(Number((await db.query('select cumulative_credit_usd from donations where id=$1',[old.id])).rows[0].cumulative_credit_usd),400)
})
test('PHP legacy fallback uses the rate at original creation when a trusted amount correction is made',async()=>{
 const current=await buy()
 const previous=await buy({created_at:beforeRate,amount:6000})
 for(const [id,amount] of [[current.id,13000],[previous.id,12000]]){
  const row=(await db.query('update donations set amount=$1 where id=$2 returning cumulative_credit_usd',[amount,id])).rows[0]
  assert.equal(Number(row.cumulative_credit_usd),800)
 }
})
test('package face value and 4x event remain independent of PHP discount and converted payment',async()=>{
 for(const amount of [3250,6500]){
  const row=await buy({selected_package_id:'december-supply-100',selected_package_title:'DECEMBER PACKAGE',selected_package_amount:100,amount})
  assert.equal(Number(row.cumulative_credit_usd),400)
  assert.equal(Number(row.selected_package_amount),100)
  assert.deepEqual(row.boosting_bonus_rewards,[])
 }
})
test('USD and GBP retain existing rates; PHP65 also applies after the 4x event ends',async()=>{
 for(const [currency,amount] of [['USD',100],['GBP',79],['PHP',6500]]){
  const during=await buy({currency,amount})
  assert.equal(Number(during.cumulative_credit_usd),400)
  const after=await buy({currency,amount,created_at:'2026-12-08T04:00:00Z'})
  assert.equal(Number(after.cumulative_credit_usd),100)
 }
})

