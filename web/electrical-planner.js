import {watts, generator, output, pole, gridPlan, insideHomeland, overlaps, connected, limit, maxLevel} from './electricity.js';
import {FACILITY_FOOTPRINTS} from './facility-config.js';

export function comparePlans(a,b) {
    if (!a?.achieved || !b?.achieved || a.achieved.length!==b.achieved.length) throw Error('Calculate both plans with the same objectives.');
    for (let i=0;i<a.achieved.length;i++) {
        const [name,value]=a.achieved[i], [other,baseline]=b.achieved[i];
        if (name!==other || !Number.isFinite(value) || !Number.isFinite(baseline)) throw Error('Incompatible plan objectives.');
        const difference=value-baseline;
        if (Math.abs(difference)>1e-9*Math.max(1,Math.abs(value),Math.abs(baseline))) return Math.sign(difference);
    }
    return 0;
}

export function keepsCommitments(plan,reference) {
    return (reference.commitments||[]).every(old=>{
        if (!old.possible) return true;
        const next=plan.commitments.find(c=>c.item===old.item && c.kind===old.kind);
        return next?.possible && next.held+1e-6>=old.held &&
            (next.kind!=='units' || next.busy+1e-5>=old.held);
    });
}

const infrastructure=n=>n.facility===generator || n.facility===pole;
const distance=(a,b)=>Math.hypot(a.x+a.w/2-b.x-b.w/2,a.y+a.h/2-b.y-b.h/2);
function physical(node) {
    const [width,height]=FACILITY_FOOTPRINTS[node.facility];
    return {...node,w:node.rotated?height:width,h:node.rotated?width:height,
        radius:node.facility===generator?5.5:node.facility===pole?3.5:0};
}

// Every entry in occupied includes its actual rotated footprint, including storage.
export function relocatedRooms(rooms,nodes) {
    return rooms.map(r=>{
        const move=nodes.find(n=>n.id===r.id && n.relocated);
        return move?{...r,x:move.x,y:move.y}:r;
    });
}

export function validatePlacement(nodes,ctx) {
    for(const n of nodes.filter(n=>n.relocated)) {
        const original=ctx.map.find(r=>r.id===n.id);
        if(!ctx.relocate || !original || original.group!=null || original.building ||
            !Object.hasOwn(watts,original.facility) || ctx.locks.some(l=>l.id===n.id && l.positionLocked))
            throw Error('This production building cannot be relocated.');
    }
    const placed=relocatedRooms(ctx.map,nodes);
    if(nodes.some(n=>n.relocated) && placed.some((r,i)=>placed.slice(0,i).some(o=>overlaps(r,o))))
        throw Error('Relocated building overlaps an occupied footprint.');
    const {inventory,locks,rv,input}=ctx, map=placed;
    const ids=new Set();
    for (const n of nodes) {
        if (!n.id || ids.has(n.id)) throw Error('Duplicate physical unit.');
        ids.add(n.id);
        const rect=physical(n);
        if (!insideHomeland(rect,rv)) throw Error('Placement outside open plots.');
        if (infrastructure(n)) {
            const owned=inventory.find(i=>i.id===n.id && i.facility===n.facility && i.level===n.level);
            if (!owned || map.some(r=>overlaps(rect,r))) throw Error('Infrastructure is unowned or its footprint is occupied.');
        } else {
            const unit=map.find(m=>m.id===n.id);
            if (!unit || unit.facility!==n.facility || unit.level!==n.level || unit.x!==n.x || unit.y!==n.y ||
                unit.w!==rect.w || unit.h!==rect.h) throw Error('Consumer does not match its physical unit.');
        }
    }
    const network=gridPlan({...input,electricity:{rv,nodes}},new Set());
    for (const lock of locks) {
        const n=nodes.find(x=>x.id===lock.id);
        if (lock.positionLocked && (!n || n.x!==lock.x || n.y!==lock.y || !!n.rotated!==!!lock.rotated)) throw Error('Position lock violated.');
        if (!lock.assignmentLocked) continue;
        if (!n || n.mode!==lock.mode) throw Error('Assignment lock violated.');
        if(n.facility===generator) {
            const valid=input.aniimo?.startsWith('roster')
                ? (lock.member===-2 ? n.member>=0 : n.member===lock.member)
                : n.lightning===lock.lightning;
            if(!valid) throw Error('Generator staffing lock violated.');
        }
    }
    for (const n of nodes.filter(n=>n.facility===generator)) {
        if(input.aniimo?.startsWith('roster') && n.member>=0 && network.equipment.find(e=>e.id===n.id)?.member!==n.member)
            throw Error('A generator worker is unavailable.');
    }
    return network;
}

function sites(kind,ctx) {
    const [w,h]=FACILITY_FOOTPRINTS[kind], result=[], seen=new Set();
    const offer=(x,y)=>{
        const key=x+','+y;
        if (seen.has(key)) return;
        seen.add(key);
        const r={facility:kind,x,y,w,h,radius:kind===generator?5.5:3.5};
        if (insideHomeland(r,ctx.rv) && !ctx.map.some(m=>overlaps(r,m))) result.push(r);
    };
    // Sparse open-ground graph plus snug sites along actual buildings.
    for(let y=0;y<60;y+=3) for(let x=0;x<80;x+=3) offer(x,y);
    for(const r of ctx.map) {
        offer(r.x-w,r.y); offer(r.x+r.w,r.y); offer(r.x,r.y-h); offer(r.x,r.y+r.h);
    }
    return result;
}

function poleGraph(sites) {
    const buckets=new Map();
    for(const p of sites) {
        const key=[Math.floor(p.x/7),Math.floor(p.y/7)].join(',');
        if(!buckets.has(key)) buckets.set(key,[]);
        buckets.get(key).push(p);
    }
    const edges=new Map();
    for(const p of sites) {
        const nearby=[];
        for(let x=Math.floor(p.x/7)-1;x<=Math.floor(p.x/7)+1;x++)
            for(let y=Math.floor(p.y/7)-1;y<=Math.floor(p.y/7)+1;y++)
                for(const q of buckets.get([x,y].join(','))||[])
                    if(p!==q && connected(p,q) && !overlaps(p,q)) nearby.push(q);
        edges.set(p,nearby);
    }
    return {sites,edges};
}

function route(target,roots,graph,occupied,available,reverse) {
    if(roots.some(n=>connected(n,target))) return [];
    const candidates=new Set(graph.sites.filter(p=>!occupied.some(n=>overlaps(n,p))));
    const seen=new Set(), queue=[];
    for(const p of candidates) if(roots.some(n=>connected(n,p))) {queue.push([p]);seen.add(p);}
    if(reverse) queue.reverse();
    for(let i=0;i<queue.length;i++) {
        const path=queue[i], last=path[path.length-1];
        if(connected(last,target)) return path;
        if(path.length>=available) continue;
        for(const p of graph.edges.get(last)) if(candidates.has(p) && !seen.has(p) && !path.some(n=>overlaps(n,p))) {
            seen.add(p);queue.push([...path,p]);
        }
    }
    return null;
}

function reachable(nodes) {
    const active=nodes.filter(n=>infrastructure(n)||n.mode==='electric').map(physical);
    const roots=active.filter(n=>n.facility===generator && (n.member>=0 || n.lightning>0));
    for(let i=0;i<roots.length;i++) for(const n of active)
        if(!roots.includes(n) && connected(roots[i],n)) roots.push(n);
    return roots;
}

export function* placementCandidates(ctx) {
    const {inventory,locks,map,input,broader}=ctx;
    const ownedGenerators=inventory.filter(n=>n.facility===generator);
    if(ownedGenerators.length>limit(generator,ctx.rv) || inventory.filter(n=>n.facility===pole).length>limit(pole,ctx.rv) ||
        ownedGenerators.some(n=>n.level>maxLevel(ctx.rv))) throw Error('Owned equipment exceeds RV limits.');
    const anchors=locks.filter(n=>n.positionLocked || !broader || n.assignmentLocked);
    const consumers=map.filter(m=>Object.hasOwn(watts,m.facility) && !locks.some(n=>n.id===m.id && n.assignmentLocked && n.mode==='manual'));
    const ordered=[...consumers].sort((a,b)=>(b.potential||0)-(a.potential||0)||Number(!!b.busy)-Number(!!a.busy)||b.level-a.level||a.id.localeCompare(b.id));
    if(ctx.reference.electrical && !locks.some(n=>n.assignmentLocked && n.mode==='electric')) {
        yield locks.filter(n=>n.positionLocked || !broader).map(n=>({...n,mode:infrastructure(n)?'electric':'manual',lightning:0,member:-1}));
    }
    if(!ordered.length || !ownedGenerators.length) return;
    const gSites=sites(generator,ctx), graph=inventory.some(n=>n.facility===pole)?poleGraph(sites(pole,ctx)):null;
    const roster=input.aniimo?.startsWith('roster');
    const busyByWorker=new Map();
    for(const row of ctx.reference.coin_items||[]) if(row.crew!=null && row.status==='producing')
        busyByWorker.set(row.crew,(busyByWorker.get(row.crew)||0)+(row.busy_units??row.facility_count??0));
    const workers=(input.roster?.members||[]).map((m,i)=>({i,m})).filter(({m})=>m.count && m.abilities.Lightning)
        .sort((a,b)=>b.m.abilities.Lightning-a.m.abilities.Lightning || Object.keys(a.m.abilities).length-Object.keys(b.m.abilities).length);
    const unique=[];
    for(const m of ordered) if(!unique.some(n=>n.facility===m.facility)) unique.push(m);
    const targets=[...new Set([ordered[0],...unique,...ordered.filter(m=>!m.busy),...ordered])];
    // Rank generator coverage patterns across open ground, as environment devices
    // are chosen for the group of plots they can serve.
    const coverage=new Map(gSites.map(site=>[site,ordered.reduce((value,m)=>
        value+(connected(site,m)?Math.max(.15,m.potential||.5):0),0)]));
    // Interleave single-machine moves, clusters and distant grids before increasing search depth.
    for(let pass=0;pass<(broader?8:4);pass++) for(let j=0;j<targets.length;j++) {
        const round=(pass+j)%(broader?8:4);
        const siteRank=(a,b,focus)=>round%3===1?distance(a,focus)-distance(b,focus):
            (coverage.get(b)-coverage.get(a)) + (distance(a,focus)-distance(b,focus))*(round%3===2 ? 0.04 : 0.2);
        const seed=targets[j];
        const nodes=anchors.map(n=>({...n,mode:n.mode==='auto'?'manual':n.mode}));
        const ranked=[...ordered].sort((a,b)=>{
            if(round%3!==2) return distance(a,seed)-distance(b,seed);
            const value=m=>(m.potential||.5)-(m.busy?1:0)-distance(m,seed)*.015;
            return value(b)-value(a);
        });
        for(const n of nodes.filter(n=>n.facility!==generator && n.facility!==pole && !n.assignmentLocked)) n.mode='manual';
        const lockedStaff=nodes.filter(n=>n.facility===generator && n.assignmentLocked);
        const used=lockedStaff.map(n=>n.member);
        const generators=[...ownedGenerators].sort((a,b)=>Number(!!b.positionLocked)-Number(!!a.positionLocked)||b.level-a.level);
        const count=Math.min(generators.length,1+(broader?(round+j)%generators.length:round%generators.length));
        for (let i=0;i<generators.length;i++) {
            const owned=generators[(i+(broader?round:0))%generators.length];
            let n=nodes.find(n=>n.id===owned.id);
            if(n && broader && round>0 && !n.positionLocked && i<count) {
                const places=gSites.filter(s=>!nodes.some(a=>a!==n && infrastructure(a) && overlaps(s,physical(a))))
                    .sort((a,b)=>distance(a,seed)-distance(b,seed));
                places.sort((a,b)=>siteRank(a,b,seed)); const place=places[Math.min(round%3,places.length-1)];
                if(place) {n.x=place.x;n.y=place.y;}
            }
            if(n?.assignmentLocked && !(roster && n.member===-2)) continue;
            if(i>=count && !n?.assignmentLocked) {
                if(n) {n.member=-1;n.lightning=0;n.mode='electric';}
                continue;
            }
            if(!n) {
                const focus=i===0?seed:ranked[(round%2?ranked.length-1:0)];
                const available=gSites.filter(s=>!nodes.filter(infrastructure).some(a=>overlaps(s,physical(a))))
                    .sort((a,b)=>siteRank(a,b,focus));
                const place=available[Math.min(available.length-1,broader?round%3:0)];
                if(!place) continue;
                n={...owned,x:place.x,y:place.y};nodes.push(n);
            }
            n.mode='electric';
            if(roster) {
                const staffingValue=w=>output(owned.level,w.m.abilities.Lightning)/output(owned.level,4)-
                    Math.min(1,(busyByWorker.get(w.i)||0)/w.m.count);
                const able=workers.filter(w=>used.filter(i=>i===w.i).length<w.m.count)
                    .sort((a,b)=>staffingValue(b)-staffingValue(a));
                n.member=able.length?able[round%able.length].i:-1;
                n.lightning=input.roster.members[n.member]?.abilities.Lightning||0;
                used.push(n.member);
            } else {n.member=-1;n.lightning=owned.lightning??1;}
        }
        const poles=inventory.filter(n=>n.facility===pole && !nodes.some(x=>x.id===n.id));
        const size=[3,1,ordered.length,2][(j+round)%4];
        const required=ordered.filter(m=>nodes.some(n=>n.id===m.id && n.assignmentLocked && n.mode==='electric'));
        for(const unit of new Set([...required,...ranked.slice(0,size)])) {
            let n=nodes.find(n=>n.id===unit.id);
            const roots=reachable(nodes);
            if(!roots.length) break;
            const occupiedEquipment=nodes.filter(n=>infrastructure(n)||n.relocated).map(physical);
            const path=roots.some(r=>connected(r,unit))?[]:poles.length?
                route(unit,roots,graph,occupiedEquipment,poles.length,round%2===0):null;
            if(!path) {
                if(!ctx.relocate || unit.group!=null || unit.building || locks.some(l=>l.id===unit.id && l.positionLocked)) continue;
                const occupied=[...relocatedRooms(map,nodes).filter(r=>r.id!==unit.id),...nodes.filter(infrastructure).map(physical)];
                let best=null;
                for(const root of roots.filter(r=>r.radius)) {
                    for(let y=Math.floor(root.y-root.radius-unit.h);y<=root.y+root.h+root.radius;y++)
                        for(let x=Math.floor(root.x-root.radius-unit.w);x<=root.x+root.w+root.radius;x++) {
                            const at={...unit,x,y};
                            if(connected(root,at) && (!best || distance(at,unit)<distance(best,unit)) &&
                                insideHomeland(at,ctx.rv) && !occupied.some(r=>overlaps(at,r))) best=at;
                        }
                }
                if(!best) continue;
                if(!n){n={...unit};nodes.push(n);}
                Object.assign(n,{x:best.x,y:best.y,relocated:true,mode:'electric'});
                continue;
            }
            for(const place of path) nodes.push({...poles.shift(),x:place.x,y:place.y});
            if(!n) {n={...unit};nodes.push(n);}
            n.mode='electric';
        }
        if(nodes.some(n=>!infrastructure(n)&&n.mode==='electric') || nodes.some(n=>n.assignmentLocked)) yield nodes;
        // Small fixed maps can be checked completely without a tile or recipe search.
        if(!ctx.relocate && ordered.length<=3 && !poles.length && j===0 && round===0) {
            const free=ordered.filter(m=>!locks.some(l=>l.id===m.id && l.assignmentLocked));
            for(let mask=0;mask<2**free.length;mask++) {
                const variant=nodes.filter(n=>!free.some(m=>m.id===n.id));
                for(const [i,m] of free.entries()) {
                    const entered=locks.find(l=>l.id===m.id);
                    if(mask&(1<<i) || entered) variant.push({...m,...entered,mode:mask&(1<<i)?'electric':'manual'});
                }
                yield variant;
            }
        }
    }
}
