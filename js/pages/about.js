import { h } from '../util.js';
import { WORDSETS, ACHIEVEMENTS } from '../data.js';

const card = (title, description, href, action) => h('article', { class: 'card' },
  h('h3', {}, title),
  h('p', { class: 'muted' }, description),
  href && h('a', { class: 'btn sm', href }, action || 'Explore'));

export function render(root) {
  root.append(h('section', { class: 'band band-hero' }, h('div', { class: 'wrap' },
    h('span', { class: 'pill' }, 'About Typing Panda'),
    h('h1', { style: 'margin-top:.8rem' }, 'About Typing Panda — a simple place to become a better typist'),
    h('p', {}, 'Typing Panda is a free online typing practice platform designed to help students, beginners and everyday computer users improve typing speed, accuracy and consistency.'),
    h('a', { href: '/practice', class: 'btn primary' }, 'Try a free typing test'))));

  root.append(h('section', { class: 'band band-light' }, h('div', { class: 'wrap', style: 'max-width:920px' },
    h('h2', {}, 'What is Typing Panda?'),
    h('p', { class: 'muted' }, 'Typing Panda brings free typing tests, guided touch-typing lessons and progress tools together in one focused website. You can take an online typing speed test, check your words per minute (WPM) and accuracy, practise with words or quotes, or use your own text.'),
    h('p', { class: 'muted' }, 'You can start practising without signup. An optional account helps you save progress, sync results and take part in community leaderboards. Our goal is to make daily typing practice simple, accessible and useful.'),
    h('h3', { style: 'margin-top:1.5rem' }, 'Made for learners and regular typists'),
    h('p', { class: 'muted' }, 'Whether you are learning the keyboard for the first time, preparing for a computer-based exam, or improving your everyday typing, Typing Panda gives you a place to practise and measure progress.')
  )));

  root.append(h('section', { class: 'band band-dark' }, h('div', { class: 'wrap' },
    h('h2', {}, 'Explore the platform'),
    h('div', { class: 'grid g3', style: 'margin-top:1rem' },
      card('Learn touch typing', 'Follow guided lessons from home-row keys to words, sentences and paragraphs with finger guidance.', '/learn', 'Open Learn'),
      card('Free typing practice', 'Take timed typing tests, practise with words or quotes, and review WPM, accuracy and consistency.', '/practice', 'Start practising'),
      card('Typing leaderboard', 'Compare eligible typing results with the Typing Panda community and stay motivated to improve.', '/leaderboards', 'View leaderboard'),
      card('Flexible practice modes', 'Choose time, word-count, quote, zen or custom-text practice to match your goal.'),
      card('Performance insights', 'Review detailed results, speed trends, accuracy, replay and personal records after a test.'),
      card('Beginner-friendly access', 'Start as a guest without creating an account. Sign in only when you want optional account features.')
    ))));

  root.append(h('section', { class: 'band band-blue' }, h('div', { class: 'wrap' },
    h('h2', {}, 'How typing speed is measured'),
    h('div', { class: 'grid g3', style: 'margin-top:1rem' },
      card('WPM', 'Words per minute (WPM) describes typing speed. Typing Panda calculates it using correctly typed characters, with five characters counted as one word.'),
      card('Accuracy', 'Accuracy shows how many keystrokes were correct, helping you build reliable typing habits instead of chasing speed alone.'),
      card('Consistency', 'Consistency reflects how steady your typing pace is during a test.')
    ))));

  root.append(h('section', { class: 'band band-light' }, h('div', { class: 'wrap' },
    h('h2', {}, 'Built to support steady improvement'),
    h('div', { class: 'grid g3', style: 'margin-top:1rem' },
      card('Practice resources', WORDSETS.length + ' wordsets, including common and advanced English plus programming-language wordsets.'),
      card('Guided learning', 'Structured beginner courses with a visual keyboard and finger guidance.'),
      card('Achievements', ACHIEVEMENTS.length + ' achievement badges with criteria based on saved results.')
    ))));

  root.append(h('section', { class: 'band band-lime' }, h('div', { class: 'wrap row spread' },
    h('div', {}, h('h2', { style: 'margin:0 0 .4rem' }, 'Created with a learner-first approach'),
      h('p', { style: 'margin:0' }, 'Typing Panda is created and developed by Ujjwal Pratap Singh. The project is built with HTML, CSS, JavaScript and Firebase.')),
    h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '/practice' }, 'Start a free typing test'), h('a', { class: 'btn', href: '/' }, 'Go to Home')))));
}
