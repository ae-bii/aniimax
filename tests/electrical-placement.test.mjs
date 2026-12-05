import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placementCandidates,validatePlacement,comparePlans,keepsCommitments} from '../web/electrical-planner.js';
import {generator,pole,overlaps,maxLevel,limit,output} from '../web/electricity.js';

const mine=(id,x,y)=>({facility:'Mine',level:4,w:5,h:5,id,x,y,busy:true});
const g={id:'g',facility:generator,level:4,lightning:3,member:-1};
function context() {
    return {input:{facilities:{Mine:[{count:2,level:4}]}},map:[mine('a',4,4),mine('b',10,4),{facility:'Storage Unit',id:'s',x:9,y:2,w:2,h:2}],
        inventory:[g],locks:[],rv:22,broader:true,reference:{}};
}
test('small search covers all four assignments on a two-Mine grid with legal owned infrastructure',()=>{
    const ctx=context(),seen=new Set();
    for(const nodes of placementCandidates(ctx)) {
        const grid=validatePlacement(nodes,ctx);
        seen.add(nodes.filter(n=>n.facility==='Mine'&&n.mode==='electric').map(n=>n.id).sort().join(''));
        for(const n of grid.equipment.filter(n=>n.facility===generator)) assert(ctx.map.every(r=>!overlaps(n,r)));
    }
    assert.deepEqual([...seen].sort(),['','a','ab','b']);
});
test('pole routing crosses a gap from locked equipment and respects the pole inventory',()=>{
    const ctx=context();
    ctx.map=[mine('a',35,8),mine('b',40,8),{id:'s',facility:'Storage Unit',x:18,y:10,w:2,h:2}];
    const locked={...g,x:3,y:9,mode:'electric',positionLocked:true,assignmentLocked:true};
    ctx.inventory=[locked,...Array.from({length:5},(_,i)=>({id:'p'+i,facility:pole,level:1}))];
    ctx.locks=[locked,{...ctx.map[0],positionLocked:true,assignmentLocked:true,mode:'electric'}];
    const candidate=[...placementCandidates(ctx)].find(nodes=>nodes.filter(n=>n.facility===pole).length>=2);
    assert(candidate);
    const result=validatePlacement(candidate,ctx);
    assert(result.electric_units.some(u=>u.efficiency>0));
    assert.throws(()=>validatePlacement(candidate.map(n=>n.id==='g'?{...n,x:2}:n),ctx),/lock/);
    assert.throws(()=>validatePlacement(candidate,{...ctx,inventory:[locked]}),/unowned/);
});
test('higher-priority achieved output wins and a dropped commitment cannot count as an improvement',()=>{
    const a={achieved:[['season_points',2],['coins',1]],commitments:[{item:'rock',kind:'units',held:1,possible:true,busy:1}]};
    const b={achieved:[['season_points',1],['coins',99]],commitments:[]};
    assert.equal(comparePlans(a,b),1);
    assert(!keepsCommitments(b,a));
});
test('an isolated Mine can move into coverage only with relocation enabled',()=>{
    const ctx=context(), locked={...g,x:2,y:6,mode:'electric',positionLocked:true,assignmentLocked:true};
    ctx.locks=[locked];ctx.inventory=[locked];ctx.map=[mine('far',40,8)];
    ctx.relocate=true;
    const nodes=[...placementCandidates(ctx)].find(ns=>ns.some(n=>n.relocated));
    assert(nodes);
    assert.equal(validatePlacement(nodes,ctx).electric_units[0].efficiency,1.2);
    assert.throws(()=>validatePlacement(nodes,{...ctx,relocate:false}),/cannot be relocated/);
    assert.equal(ctx.map[0].x,40);
    assert.equal(maxLevel(14),2);
    assert.equal(limit(generator,14),1);
    assert.equal(output(2,4),800);
});
