import { formatTimecode } from '../src/utils/time';
import { parseYouTubeId } from '../src/utils/youtube';

describe('formatTimecode', () => {
  it('pads to mm:ss', () => {
    expect(formatTimecode(0)).toBe('00:00');
    expect(formatTimecode(9)).toBe('00:09');
    expect(formatTimecode(92.4)).toBe('01:32');
    expect(formatTimecode(263)).toBe('04:23');
  });

  it('grows to h:mm:ss past an hour', () => {
    expect(formatTimecode(3661)).toBe('1:01:01');
  });

  it('never renders a negative or broken position', () => {
    expect(formatTimecode(-5)).toBe('00:00');
    expect(formatTimecode(NaN)).toBe('00:00');
    expect(formatTimecode(Infinity)).toBe('00:00');
  });
});

describe('parseYouTubeId', () => {
  it('accepts the forms people actually paste', () => {
    expect(parseYouTubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('  https://youtube.com/watch?v=dQw4w9WgXcQ&list=abc  ')).toBe(
      'dQw4w9WgXcQ',
    );
  });

  it('rejects anything that is not a video id', () => {
    expect(parseYouTubeId('')).toBeNull();
    expect(parseYouTubeId('https://open.spotify.com/track/abc')).toBeNull();
    expect(parseYouTubeId('not a link')).toBeNull();
    expect(parseYouTubeId('tooshort')).toBeNull();
  });
});
