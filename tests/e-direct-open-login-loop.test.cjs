'use strict';
const fs=require('node:fs');
const path=require('node:path');
function extract(source,marker){const at=source.indexOf(marker);if(at<0)throw Error("missing script");const start=source.indexOf(">",source.lastIndexOf("<script",at))+1;return source.slice(start,source.indexOf("</script>",at));}
const homeScript=extract(fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8'),'if(window.__TASUN_DIRECT_OPEN_LOGIN_RETURN_R458__)');
const materialScript=extract(fs.readFileSync(path.resolve(__dirname,'..','捷運汐止東湖線-材料查驗管控表.html'),'utf8'),'if(window.__TASUN_DIRECT_OPEN_LOGIN_GUARD_R560__)');
const test=require('node:test');
const assert=require('node:assert/strict');
// Offline only: run the exact two guards with synthetic identity and a real WHATWG URL.
function runGuard(homeScript,materialScript,URLClass,config={}){
 const origin="https://tasun-f-fixture.invalid", file="捷運汐止東湖線-材料查驗管控表";
 function store(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};}
 const ss=store(),ls=store(),role=config.role||"read",user="qa-synthetic";
 const target=config.foreign?"https://other.invalid/"+encodeURIComponent(file):(config.prefix||"/")+encodeURIComponent(file+(config.extension?".html":""))+"?v=qa";
 const home=origin+(config.home||"/")+"?next="+encodeURIComponent(target);
 let redirects=0;const location={href:home,origin,pathname:config.home||"/",search:"",hash:"",replace(){redirects++}};
 const document={cookie:"",referrer:"",documentElement:{classList:{add(){},remove(){}}},readyState:"complete"};
 const args=["window","location","sessionStorage","localStorage","document","history","setTimeout","URL"];
 const history={replaceState(){}},w={};
 if(!config.noSession)ss.setItem("tasunCurrentUser_v1",JSON.stringify({user,role}));
 new Function(...args,homeScript)(w,location,ss,ls,document,history,()=>0,URLClass);
 const consumed=w.__TASUN_CONSUME_PENDING_DIRECT_TARGET_R458__();
 const ticket=ss.getItem("tasun_direct_open_verified_r458::"+file+".html");
 if(!consumed&&!config.forceChild)return {consumed,ticket:!!ticket,blocked:null,redirects};
 if(config.forceChild)location.href=origin+"/"+encodeURIComponent(file);
 if(config.wrongUser)ss.setItem("tasunCurrentUser_v1",JSON.stringify({user:"different",role}));
 document.referrer=home;const u=new URLClass(location.href);location.pathname=u.pathname;location.search=u.search;
 const w2={};new Function(...args,materialScript)(w2,location,ss,ls,document,history,()=>0,URLClass);
 return {consumed,ticket:!!ticket,blocked:!!w2.__TASUN_AUTH_BLOCKED__,redirects};
}
const scenarios=[
  {
    "name": "admin extensionless",
    "config": {
      "role": "admin",
      "extension": false
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": false,
      "redirects": 0
    }
  },
  {
    "name": "admin html",
    "config": {
      "role": "admin",
      "extension": true
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": false,
      "redirects": 0
    }
  },
  {
    "name": "write extensionless",
    "config": {
      "role": "write",
      "extension": false
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": false,
      "redirects": 0
    }
  },
  {
    "name": "write html",
    "config": {
      "role": "write",
      "extension": true
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": false,
      "redirects": 0
    }
  },
  {
    "name": "read extensionless",
    "config": {
      "role": "read",
      "extension": false
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": false,
      "redirects": 0
    }
  },
  {
    "name": "read html",
    "config": {
      "role": "read",
      "extension": true
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": false,
      "redirects": 0
    }
  },
  {
    "name": "explicit index filename",
    "config": {
      "home": "/index.html"
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": false,
      "redirects": 0
    }
  },
  {
    "name": "foreign next",
    "config": {
      "foreign": true
    },
    "expected": {
      "consumed": false,
      "ticket": false,
      "blocked": null,
      "redirects": 0
    }
  },
  {
    "name": "cold child",
    "config": {
      "noSession": true,
      "forceChild": true
    },
    "expected": {
      "consumed": false,
      "ticket": false,
      "blocked": true,
      "redirects": 1
    }
  },
  {
    "name": "wrong identity",
    "config": {
      "wrongUser": true
    },
    "expected": {
      "consumed": true,
      "ticket": true,
      "blocked": true,
      "redirects": 1
    }
  }
];
for(const extension of [false,true])scenarios.push({name:"project subpath "+(extension?"html":"extensionless"),config:{home:"/Tasun/",prefix:"/Tasun/",extension},expected:{consumed:true,ticket:true,blocked:false,redirects:0}});
for(const {name,config,expected} of scenarios)test('E direct-open: '+name,()=>assert.deepEqual(runGuard(homeScript,materialScript,URL,config),expected));
