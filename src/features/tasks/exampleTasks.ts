import type { Task } from '../../types/shared';

const exampleTasks: Omit<Task, 'createdAt'>[] = [
  {
    id: 'task-1', title: 'Revise System Architecture Draft', tag: 'Architecture', dueTime: '5:00 PM',
    estimatedCycles: 2, completedCycles: 1, section: 'today', status: 'pending', completedAt: null,
  },
  {
    id: 'task-2', title: 'Wireframe Mobile Companion Sheet', tag: 'Design', dueTime: 'Tomorrow',
    estimatedCycles: 1, completedCycles: 0, section: 'today', status: 'pending', completedAt: null,
  },
  {
    id: 'task-3', title: 'Synthesize User Interview Key Insights', tag: 'Research', dueTime: 'Nov 18',
    estimatedCycles: 3, completedCycles: 0, section: 'today', status: 'pending', completedAt: null,
  },
  {
    id: 'task-4', title: 'Audit Token Hues for High Contrast WCAG AAA', tag: 'Design', dueTime: 'Friday',
    estimatedCycles: 2, completedCycles: 0, section: 'today', status: 'pending', completedAt: null,
  },
];

export function createExampleTasks(): Task[] {
  return exampleTasks.map((task) => ({ ...task, createdAt: new Date().toISOString() }));
}

export function classifyExampleTask(task: Task) {
  const example = exampleTasks.find(({ id }) => task.id === id);
  if (!example) return 'personal';
  const keys = Object.keys(example) as (keyof typeof example)[];
  return keys.every((key) => task[key] === example[key]) ? 'unchanged-example' : 'edited-example';
}
