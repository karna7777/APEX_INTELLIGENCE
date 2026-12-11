// Browser transport for the published historical workstation.
const datasets = new Map();
async function read(name) {
  if (!datasets.has(name)) {
    datasets.set(name, fetch("/records/" + name + ".json").then(response => {
      if (!response.ok) throw Error("Unable to load " + name);
      return response.json();
    }).catch(error => { datasets.delete(name); throw error; }));
  }
  return datasets.get(name);
}

function forecast(model, {lap, history: [a,b,c]}) {
  const features = [lap,c-b,b-a,c-a].map(x => Math.round(x*1e6)/1e6);
  let change = model.base;
  for (const tree of model.trees) {
    let node = tree[0];
    while (node.length > 1) node = tree[features[node[0]] <= node[1] ? node[2] : node[3]];
    change += node[0];
  }
  const seconds = c + change;
  return {model:model.selected, seconds, lower:seconds-model.radius, upper:seconds+model.radius,
    versus_last:seconds-c, scope:"Historical screened proxy. Nominal 80% interval. Input support and live timing unverified."};
}

async function strategy({pace,laps,wear,gain,pit,noise}) {
  const simulation = await read("simulation");
  const total = n => n*pace + wear*n*(n-1)/2;
  const base = total(laps);
  const rows = Array.from({length:laps}, (_, after) => {
    const remaining = laps-after;
    const seconds = after ? total(after)+total(remaining)-gain*remaining+pit : base;
    const delta = seconds-base;
    const [mean,p10,p90] = simulation.stats[laps][Number(after>0)].map(value => seconds+value*noise);
    const faster = after ? simulation.pit.filter(value => delta+value*noise<0).length/5000 : 0;
    return {after,seconds,mean,p10,p90,delta,plus_two_pit:delta+(after?2:0),faster};
  });
  return {scope:"Assumed wear and fresh-tyre gain. Unconstrained scenarios, no legality or causal claims.",
    seed:42, draws:5000, best:rows.reduce((a,b)=>a.seconds<=b.seconds?a:b).after, rows};
}

export async function hostedApi(path,body) {
  if (!body) return read(path);
  if (path === "forecast") return forecast(await read("model"),body);
  if (path === "strategy") return strategy(body);
  if (path === "engineer" && body.topic === "strategy") {
    const result = await strategy(body.scenario);
    const action = result.best ? "stop after scenario lap "+result.best : "stay out";
    return {answer:"Under these assumptions the shortest expected time is to "+action+". Rules and traffic are excluded.",
      source:"strategy / submitted assumptions",evidence:result.rows[result.best]};
  }
  if (path === "engineer") return read("engineer/"+body.topic);
  throw Error("Unknown workspace request");
}
