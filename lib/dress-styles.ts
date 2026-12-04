import styles from '../public/assets/3d/dresses/styles.json';

export const dressStyles = styles;
export function dressStyleFor(id?: string) { return id ? dressStyles.find(style => style.id === id) : undefined; }
export function compatibleFits(category: string, style?: string): ('male'|'female')[] {
  return category === 'Dress' && dressStyleFor(style) ? ['female'] : ['male','female'];
}
export function garmentLabel(category: string, style?: string) { return category === 'Dress' ? dressStyleFor(style)?.label || category : category; }
