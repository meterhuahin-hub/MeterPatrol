// Google sign-in gate for the Vercel-hosted app (decision ก1). Shown over the current page so nothing typed is lost.
(function(){
  let pending=null;
  const loadScript=src=>new Promise((ok,fail)=>{if(window.google&&window.google.accounts&&window.google.accounts.id)return ok();const s=document.createElement('script');s.src=src;s.async=true;s.onload=()=>ok();s.onerror=()=>fail(new Error('โหลดปุ่ม Google ไม่สำเร็จ'));document.head.append(s);});
  function overlay(){
    let box=document.getElementById('mpGoogleGate');if(box)return box;
    box=document.createElement('div');box.id='mpGoogleGate';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','mpGoogleGateTitle');
    box.style.cssText='position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(30,12,44,.55);font-family:Tahoma,sans-serif';
    box.innerHTML='<div style="width:min(420px,100%);background:#fff;border-radius:18px;padding:24px;box-sizing:border-box;color:#351149;display:grid;gap:14px;text-align:center"><h2 id="mpGoogleGateTitle" style="margin:0;font-size:20px">เข้าสู่ระบบด้วย Google</h2><p style="margin:0;line-height:1.6;color:#4b3a5a">ใช้บัญชี Google ที่ได้รับอนุญาตให้ใช้งานระบบ ข้อมูลที่กรอกไว้ยังอยู่ครบ</p><div id="mpGoogleButton" style="display:flex;justify-content:center;min-height:44px"></div><p id="mpGoogleStatus" role="status" style="margin:0;color:#b42318;min-height:1.4em"></p><button type="button" id="mpGoogleRetry" hidden style="min-height:44px;border-radius:12px;border:1px solid #d7c6e3;background:#fff;color:#62258a;font:inherit">ลองใหม่</button></div>';
    document.body.append(box);return box;
  }
  async function signIn(credential){
    const status=document.getElementById('mpGoogleStatus');status.textContent='กำลังตรวจบัญชี…';
    const r=await fetch('/api/auth/google',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({credential})});
    if(!r.ok){status.textContent='เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่';return false;}
    return true;
  }
  window.showGoogleGate=function(message){
    if(pending){if(message)document.getElementById('mpGoogleStatus').textContent=message;return pending;}
    pending=new Promise(resolve=>{
      const box=overlay();box.hidden=false;
      const status=document.getElementById('mpGoogleStatus'),retry=document.getElementById('mpGoogleRetry');status.textContent=message||'';
      const load=async()=>{
        retry.hidden=true;
        try{
          if(message&&window.google&&google.accounts&&google.accounts.id&&google.accounts.id.disableAutoSelect)google.accounts.id.disableAutoSelect();
          const cfgReply=await fetch('/api/config',{credentials:'same-origin'});if(!cfgReply.ok)throw new Error('โหลดหน้าเข้าสู่ระบบไม่สำเร็จ');const cfg=await cfgReply.json();
          await loadScript('https://accounts.google.com/gsi/client');
          google.accounts.id.initialize({client_id:cfg.googleClientId,callback:async reply=>{if(await signIn(reply.credential)){box.remove();pending=null;resolve();}}});
          const holder=document.getElementById('mpGoogleButton');holder.replaceChildren();google.accounts.id.renderButton(holder,{theme:'outline',size:'large',text:'signin_with',locale:'th'});
        }catch(error){status.textContent=(error&&error.message&&!/JSON|Unexpected/.test(error.message)?error.message:'โหลดหน้าเข้าสู่ระบบไม่สำเร็จ')+' กรุณาตรวจอินเทอร์เน็ตแล้วกดลองใหม่';retry.hidden=false;}
      };
      retry.onclick=load;load();
    });
    return pending;
  };
})();
