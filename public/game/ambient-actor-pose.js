import {groundPeerActor} from './persistent-precinct-activity.js';
// Ambient animation uses the existing distance cadence. The renderer applies
// floor/pose offsets after it, including frames that skip animation.
export function updateAmbientActorPose(item,npc,seconds,now,animationMs){
 if(!item.actor)return false;
 const animated=now-(item.animatedAt??-Infinity)>=animationMs;
 if(animated){item.actor.animate(seconds,npc.moving,{speed:npc.speed||1.4,action:npc.action});item.animatedAt=now;}
 groundPeerActor(item,npc.elevation||0,npc.poseOffset||0,animated);
 return animated;
}
