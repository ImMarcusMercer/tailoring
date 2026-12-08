export const modelPoses = ['neutral', 'relaxed', 'staggered'] as const;
export type ModelPose = typeof modelPoses[number];
export const poseLabels: Record<ModelPose, string> = { neutral: 'Original A-pose', relaxed: 'Relaxed arms', staggered: 'Staggered stance' };
