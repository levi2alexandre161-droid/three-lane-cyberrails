// Event-only protection, independent of normal inventory shields.
// Integration must consult this policy before applying fatal obstacle collisions.
export type KuramaStage = "inactive" | "arrival" | "attacks" | "impact" | "blackout" | "crater" | "falling" | "underground" | "returning" | "finished" | "cancelled";
export type KuramaProtection = Readonly<{active:boolean; showShield:boolean; preventFatalObstacleCollision:boolean}>;
export function getKuramaProtection(stage:KuramaStage):KuramaProtection {
  const active = stage==="arrival" || stage==="attacks" || stage==="impact" || stage==="blackout" || stage==="crater" || stage==="falling";
  return {active,showShield:active,preventFatalObstacleCollision:active};
}
// Do not consume normal shields while event protection handles a collision.
// Do not modify coin collection, No Coin timing, or duel rules here.
// Event runs with invulnerability must not be submitted as ordinary competitive records.
// The integration layer must enforce this at the start of the event.
