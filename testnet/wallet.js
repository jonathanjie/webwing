function webwingTestWallet(wallets) {
  if (window !== top || location.hostname !== "127.0.0.1") return;
  const menu = document.createElement("aside");
  menu.id = "ww-lab";
  menu.setAttribute("aria-label","Local test controls");
  menu.innerHTML = `<div class="lab-inner">
    <div class="lab-name"><b>Local USDC rehearsal</b><span>Simulated balances · No real wallet</span></div>
    <label>Test account<select id="lab-user"></select></label>
    <div class="lab-steps" id="lab-steps"></div>
    <button type="button" id="lab-reset">Reset</button>
    <details><summary>Help</summary>
      <div class="lab-help">
        <h2>Try a subscription</h2>
        <p>The built-in subscriber account starts with 150,000 test USDC. Subscribe 25,000 to enter Glider, then choose Fill target and Confirm settlement.</p>
        <p>Try a partial repayment before funding the rest. For a refund instead, reset, subscribe again and close below the target. Reset discards all local operations.</p>
        <p>For a transfer, copy a local recipient address. A transfer to the ineligible account is declined.</p>
        <div id="lab-accounts"></div>
        <a href="/__replay/ledger" target="_blank" rel="noopener noreferrer">Inspect current ledger ↗</a>
      </div>
    </details>
  </div><div role="status" id="lab-message"></div>`;
  document.body.prepend(menu);
  const get = id=>document.getElementById(id);
  const picker = get("lab-user");
  for (const [i,wallet] of wallets.entries()) {
    picker.add(new Option(wallet.name+" · "+wallet.address.slice(-4),String(i)));
    const entry = document.createElement("p");
    const code = document.createElement("code");
    code.textContent = wallet.address;
    entry.append(wallet.name,code);
    get("lab-accounts").append(entry);
  }
  const savedIndex = Number(sessionStorage.getItem("ww-replay-actor"));
  if (wallets[savedIndex]) picker.value=String(savedIndex);
  const wallet = () => wallets[picker.selectedIndex].address;
  let sequence=0;
  const events = new Map();
  const chainId = "0x7a69";
  const post = async (path,body)=>{
    const r=await fetch("/__replay/"+path,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body),redirect:"error"});
    if (!r.ok) throw Error("Local rehearsal unavailable. Refresh to check the stage.");
    return r.json();
  };
  const provider = {
    on(name,fn) {
      if (!events.has(name)) events.set(name,new Set());
      events.get(name).add(fn);
      return this;
    },
    removeListener(name,fn) { events.get(name)?.delete(fn); return this; },
    async request({method,params=[]}) {
      if (method==="eth_accounts" || method==="eth_requestAccounts") return [wallet()];
      if (method==="eth_chainId") return chainId;
      if (method==="eth_sendTransaction" && params[0]?.from?.toLowerCase()!==wallet().toLowerCase())
        throw Error("Select the original local test account.");
      const r=await post("chain",{jsonrpc:"2.0",id:++sequence,method,params});
      if (r.error) throw Object.assign(Error(r.error.message),r.error);
      if (method==="eth_sendTransaction") await update().catch(statusFailed);
      return r.result;
    },
  };
  Object.defineProperty(window,"webwingLocalWallet",{value:provider});
  picker.onchange=()=>{
    sessionStorage.setItem("ww-replay-actor",picker.value);
    for (const fn of events.get("accountsChanged")||[]) fn([wallet()]);
  };
  const stepNames={fill:"Fill target",miss:"Close below target",confirm:"Confirm settlement",
    fail:"Fail after 40% release",first:"Fund 40% of principal",paid:"Fund remaining amount"};
  let working=false;
  async function advance(step) {
    if (working) return;
    working=true;
    menu.querySelectorAll("button,select").forEach(b=>b.disabled=true);
    get("lab-message").textContent="Applying local step…";
    try{
      await post("step",{step});
      if (step==="reset") sessionStorage.removeItem("ww-replay-actor");
      location.reload();
    } catch(e) {
      get("lab-message").textContent=e.message;
      menu.querySelectorAll("button,select").forEach(b=>b.disabled=false);
      working=false;
    }
  }
  async function update(){
    const data = await (await fetch("/__replay/status",{cache:"no-store"})).json();
    get("lab-steps").replaceChildren(...data.options.map(step=>{
      const button=document.createElement("button");
      button.type="button";
      button.textContent=stepNames[step];
      button.onclick=()=>advance(step);
      return button;
    }));
  }
  get("lab-reset").onclick=()=>advance("reset");
  function statusFailed(){ get("lab-message").textContent="Unable to read the local state. Refresh before continuing."; }
  update().catch(statusFailed);
}
