import type { EndingId } from '../contracts';

export interface EndingCopy { title: string; body: string[]; share: string; desk: string }

export const ENDINGS: Record<EndingId, EndingCopy> = {
  topper: {
    title: 'First in class',
    body: ['Your name is on the merit list. It is spelled wrong, but it is first.', 'Your relatives have been informed. They have asked what happened to the other marks.'],
    share: 'I topped the exam with one eye open.', desk: '#8a5632',
  },
  larper: {
    title: 'Certificate of Convincing',
    body: ['This certifies that the student knew very little and said it extremely well.', 'The professor has recommended you for management.'],
    share: 'I knew nothing and said it extremely well.', desk: '#4d3aa0',
  },
  dean: {
    title: 'See the Dean',
    body: ['Dear Student,', 'You were removed from a lecture this week. The professor describes the sound of your head on the desk as "percussive".', 'Kindly bring a parent. Kindly also bring the desk.'],
    share: 'I have been asked to bring a parent.', desk: '#21463a',
  },
  scraped: {
    title: 'Passed. Technically.',
    body: ['You passed by a margin the university is calling "a rounding decision".', 'Nobody will ever ask about this week. Do not bring it up.'],
    share: 'I passed. We are not discussing the margin.', desk: '#6f9482',
  },
  rested: {
    title: 'Rested',
    body: ['You went to bed.', 'In the morning you were awake, and the professor talked, and you wrote it down.', 'That was it. That was the whole solution.'],
    share: 'I slept. That was the whole solution.', desk: '#d9b98a',
  },
};
