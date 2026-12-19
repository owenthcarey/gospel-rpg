import { describe, expect, it } from 'vitest';
import { MessageHistory, storedChatFilter } from '../../src/ui/messages';

describe('message history and chatbox', () => {
  it('reads the chatbox oldest first and keeps only the newest lines', () => {
    const history = new MessageHistory();
    for (const n of [1, 2, 3, 4]) history.add(`Line ${n}`, 'story');
    const chat = history.chat(3);
    expect(chat).not.toContain('Line 1');
    expect(chat.indexOf('Line 2')).toBeLessThan(chat.indexOf('Line 4'));
  });

  it('begins again empty for a journey that replaces another', () => {
    const history = new MessageHistory();
    history.add('Welcome to Capernaum. Speak with Simon by the boats to begin.', 'story');
    history.add('Traveler: Peace be with you', 'story', true);
    history.clear();
    expect(history.chat(40)).toBe('');
    expect(history.view()).toContain('Game messages will appear here');
    // The same line said to the new journey is its first, not a repeat of the old one's.
    history.add('Welcome to Capernaum. Speak with Simon by the boats to begin.', 'story');
    expect(history.chat(40)).not.toContain('×2');
  });

  it('counts repeats on one chat line', () => {
    const history = new MessageHistory();
    history.add('Move closer', 'warning');
    history.add('Move closer', 'warning');
    expect(history.chat(5)).toContain('(×2)');
  });

  it('shows celebrations in the chatbox without adding them to Messages', () => {
    const history = new MessageHistory();
    history.add('The nets are ready.', 'story');
    history.add("Congratulations, you've completed a story: Into the deep!", 'memory', true);
    expect(history.chat(5)).toContain('data-chat="celebration"');
    expect(history.view()).toContain('The nets are ready.');
    expect(history.view()).not.toContain('Congratulations');
  });

  it('keeps a celebration that nothing else announces in Messages', () => {
    const history = new MessageHistory();
    history.add('You have unlocked a new music track: Bread and Embers.', 'memory', true, false);
    expect(history.chat(5)).toContain('data-chat="celebration"');
    expect(history.view()).toContain('Bread and Embers');
  });

  it('escapes message text', () => {
    const history = new MessageHistory();
    history.add('<b>bold</b>', 'story');
    expect(history.chat(1)).toContain('&lt;b&gt;');
  });

  it('splits game feedback from spoken lines for the Game and Public filters', () => {
    const history = new MessageHistory();
    history.add('The nets are ready.', 'story');
    history.add('Traveler: Peace be with you!', 'story', true);
    history.add('Move closer', 'warning');
    expect(history.chat(5)).toContain('Peace be with you!');
    expect(history.chat(5)).toContain('Move closer');
    expect(history.chat(5, 'game')).not.toContain('Peace be with you!');
    expect(history.chat(5, 'game')).toContain('The nets are ready.');
    expect(history.chat(5, 'public')).toContain('Peace be with you!');
    expect(history.chat(5, 'public')).not.toContain('Move closer');
    // The limit counts only the lines a filter shows.
    expect(history.chat(1, 'public')).toContain('Peace be with you!');
  });

  it('reads a greeted neighbor’s answer as speech, name first, under Public', () => {
    const history = new MessageHistory();
    history.add('Villager: Good day to you.', 'story');
    history.add('A villager: nobody in particular.', 'story');
    expect(history.chat(5, 'public')).toContain(
      '<span class="chat-name">Villager:</span> <span class="chat-said">Good day to you.</span>',
    );
    expect(history.chat(5, 'public')).not.toContain('nobody in particular');
    expect(history.chat(5, 'game')).not.toContain('Good day to you.');
    history.add('Wayfarer: Good walking weather, this.', 'story');
    expect(history.chat(5, 'public')).toContain('<span class="chat-name">Wayfarer:</span>');
  });

  it('remembers a chosen chat filter and falls back to All', () => {
    const storage = (value: string | null) => ({ getItem: () => value });
    expect(storedChatFilter(storage('public'))).toBe('public');
    expect(storedChatFilter(storage('game'))).toBe('game');
    expect(storedChatFilter(storage('trade'))).toBe('all');
    expect(storedChatFilter(storage(null))).toBe('all');
    expect(storedChatFilter(undefined)).toBe('all');
    const refusing = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(storedChatFilter(refusing)).toBe('all');
  });
});
