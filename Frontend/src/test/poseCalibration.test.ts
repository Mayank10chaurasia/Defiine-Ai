import {it,expect} from 'vitest';
import {measurePose,PoseCalibration} from '../components/interview/PoseCalibration';
const neutral={x:.45,y:.52,side:.48,down:.4};
it('calibrates to individual posture and ignores a missing face',()=>{
 const c=new PoseCalibration();
 for(let i=0;i<14;i++)expect(c.measure(neutral)).toBeNull();
 expect(c.measure(neutral)?.head_down).toBe(0);
 expect(c.measure(null)).toBeNull();
 expect(c.measure({...neutral,down:.5})?.head_down).toBeCloseTo(.1);
});
it('rejects unstable calibration and closed eyes',()=>{
 const c=new PoseCalibration();
 for(let i=0;i<30;i++)c.measure({...neutral,x:i%2?.3:.7});
 expect(c.ready).toBe(false);
 expect(measurePose(Array(478).fill({x:.5,y:.5}),640,480)).toBeNull();
});
