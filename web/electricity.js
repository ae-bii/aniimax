import {overlaps} from './layout.js';
import { FACILITY_FOOTPRINTS, HOMELAND_PLOTS, HOMELAND_PLOT_SIZE } from './facility-config.js';

export const watts = Object.freeze({
    Mine: 30, Well: 30, 'Aniipod Maker': 30, 'Dance Pad Polisher': 30,
    'Carousel Mill': 15, 'Crafting Table': 15, 'Claw Game Cooker': 15, 'Jukebox Dryer': 15,
    'Simmering Pot': 15, 'Phonolfactory Table': 15, 'Bouncy Brew Keg': 15, 'Blazing Stove': 15,
    'Pickling Jar': 15, 'Joy Wheel Loom': 15, 'Woodworking Bench': 15, 'Chimney Kiln': 15,
});
export const generator = 'Crackle Generator', pole = 'Crackle Power Pole';
export const maxLevel = rv => [12,14,16,18,20].filter(level => rv >= level).length;
export function limit(name, rv) {
    if (name === generator) return [12,15,18].filter(level => rv >= level).length;
    return [12,14,16,18,20].filter(level => rv >= level).length * 6;
}
export function output(level, lightning) {
    return [0,600,800,1000,1200,1500][level] * Math.min(1, lightning / [1,1,2,3,3,3][level]);
}
export {overlaps} from './layout.js';

export function insideHomeland({x,y,w,h},rv) {
    if (![x,y,w,h].every(v=>Number.isFinite(v)&&Number.isInteger(v*4)) || w<=0 || h<=0 ||
        !Number.isInteger(rv) || rv<1 || rv>22 || x<0 || y<0 || x+w>80 || y+h>60) return false;
    for(let row=Math.floor(y/HOMELAND_PLOT_SIZE.h);row<Math.ceil((y+h)/HOMELAND_PLOT_SIZE.h);row++)
        for(let col=Math.floor(x/HOMELAND_PLOT_SIZE.w);col<Math.ceil((x+w)/HOMELAND_PLOT_SIZE.w);col++)
            if(HOMELAND_PLOTS[row][col]>rv) return false;
    return true;
}

export function connected(a,b) {
    return !!(a.radius||b.radius) &&
        Math.abs(a.x+a.w/2-b.x-b.w/2)<=(a.radius||a.w/2)+(b.radius||b.w/2) &&
        Math.abs(a.y+a.h/2-b.y-b.h/2)<=(a.radius||a.h/2)+(b.radius||b.h/2);
}

export function gridPlan(input, choices) {
    const {nodes, rv} = input.electricity;
    const groups = [], assigned = [], equipment = [], electric_units = [];
    const staff = new Map();
    if (input.aniimo?.startsWith('roster')) {
        const candidates=nodes.map((node,index)=>({node,index})).filter(({node,index})=>
            node.facility===generator && (node.mode!=='auto'||choices.has(index)));
        candidates.sort((a,b)=>Number(!!a.node.automaticMember)-Number(!!b.node.automaticMember));
        for (const {node,index} of candidates) {
            const member=input.roster.members[node.member];
            if (!member?.abilities.Lightning || assigned.filter(m=>m===node.member).length>=member.count) continue;
            staff.set(index,node.member);
            assigned.push(node.member);
        }
    }
    const counts = new Map();
    for (const [i, n] of nodes.entries()) {
        const {facility, x, y} = n;
        const dimensions = FACILITY_FOOTPRINTS[facility];
        if (!dimensions || !(Object.hasOwn(watts, facility) || facility === generator || facility === pole)) throw Error('Unknown electrical facility');
        const [w,h] = n.rotated ? [dimensions[1],dimensions[0]] : dimensions;
        if (!insideHomeland({x,y,w,h},rv)) throw Error('Equipment extends outside the unlocked homeland or quarter-tile grid');
        if (equipment.some(a => overlaps(a,{x,y,w,h}))) throw Error('Electrical equipment footprints overlap');
        const number = (counts.get(facility)||0)+1;
        counts.set(facility,number);
        let supply=0, demand=0, level=n.level, active=true, lightning=0;
        if (facility === generator || facility === pole) {
            if (number>limit(facility,rv)) throw Error('RV placement limit exceeded for '+facility);
            if (facility === generator) {
                if (!Number.isInteger(level)||level<1||level>maxLevel(rv)) throw Error('Generator level exceeds the RV limit');
                lightning=n.lightning;
                if (input.aniimo?.startsWith('roster')) {
                    lightning=input.roster.members[staff.get(i)]?.abilities.Lightning || 0;
                }
                if (!Number.isInteger(lightning)||lightning<0||lightning>4) throw Error('Invalid Lightning level');
                if (n.mode==="auto" && !choices.has(i)) lightning=0;
                supply=output(level,lightning);
            }
        } else {
            const owned=(input.facilities[facility]||[]).filter(t=>t.level===level).reduce((s,t)=>s+t.count,0);
            if (equipment.filter(a=>a.facility===facility&&a.level===level).length>=owned) throw Error('Check owned '+facility+' levels');
            active=n.mode==='electric'||(n.mode==='auto'&&choices.has(i));
            demand=active ? watts[facility]*level : 0;
        }
        const radius=facility===generator?5.5:facility===pole?3.5:0;
        const node={id:n.id,rotated:!!n.rotated,facility,x,y,w,h,number,level,supply,demand,active,radius,lightning,member:staff.get(i)};
        equipment.push(node);
        if (!active) continue;
        const group=[node];
        for (let j=groups.length-1;j>=0;j--) if (groups[j].some(a=>connected(a,node))) group.push(...groups.splice(j,1)[0]);
        groups.push(group);
    }
    const grids=groups.map((group,i)=>{
        const supply=group.reduce((v,n)=>v+n.supply,0), demand=group.reduce((v,n)=>v+n.demand,0);
        const efficiency=demand ? Math.min(1.2,supply/demand) : 0;
        for (const node of group) {
            node.grid=i+1;
            if (node.demand) electric_units.push({facility:node.facility,number:node.number,level:node.level,efficiency});
        }
        return {supply,demand,efficiency};
    });
    return {equipment,grids,electric_units,generator_staff:assigned};
}
