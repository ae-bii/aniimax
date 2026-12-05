import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gridPlan,output,generator,pole} from '../web/electricity.js';

const gen=(x=2,lightning=3)=>({facility:generator,level:4,lightning,x,y:2});
const mine=(x,mode='electric')=>({facility:'Mine',level:6,x,y:2,mode});
const wire=x=>({facility:pole,level:1,x,y:2});
const grid=(nodes,options={})=>gridPlan({electricity:{rv:22,nodes},facilities:{Mine:[{count:20,level:6}]},...options},new Set());
test('level four generator output saturates at Lightning 3',()=>{
    assert.deepEqual([0,1,2,3,4].map(l=>output(4,l)),[0,400,800,1200,1200]);
});
test('one Mine can relay to a pole; a staffed Mine isolates the second grid',()=>{
    const nodes=[gen(),mine(8),wire(15.75),mine(19)];
    assert.deepEqual(grid(nodes).grids,[{supply:1200,demand:360,efficiency:1.2}]);
    nodes[1].mode='manual';
    assert.equal(grid(nodes).grids.length,2);
    assert.equal(grid(nodes).electric_units[0].efficiency,0);
});
test('connected generators add, disconnected generators stay independent',()=>{
    const net=grid([gen(),gen(6,1),mine(10),gen(60),mine(63)]);
    assert.deepEqual(net.grids.map(g=>g.supply),[1600,1200]);
});
test('one roster worker cannot staff two generators',()=>{
    const nodes=[{...gen(),member:0},{...gen(6),member:0},mine(10)];
    const net=grid(nodes,{aniimo:'roster',roster:{members:[{count:1,abilities:{Lightning:2}}]}});
    assert.deepEqual(net.generator_staff,[0]);
    assert.equal(net.grids[0].supply,800);
});
test('measured demand and overload examples',()=>{
    for(const demand of [540,900,1005,1080,1200,1350]){
        const nodes=[gen()],facilities={};
        // A connected row of poles supplies machines on both sides.
        for(let i=0;i<10;i++) nodes.push(wire(5+i*6));
        let remaining=demand;
        for(let i=0;remaining;i++){
            const level=Math.min(6,remaining/15),facility='Crafting Table';
            nodes.push({facility,level,x:4+i*4,y:5,mode:'electric'});
            (facilities[facility]??=[]).push({count:1,level});
            remaining-=level*15;
        }
        assert.equal(grid(nodes,{facilities}).grids[0].efficiency,Math.min(1.2,1200/demand));
    }
});

