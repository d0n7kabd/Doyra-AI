// Song + doira on the public site: the song plays from its official YouTube
// upload (embedded, so nothing is copied here), and the doira follows the
// video's clock. offset = seconds into the video where the song's own time 0 is.
let apiReady = null;
function loadApi() {
  if (apiReady) return apiReady;
  apiReady = new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) { resolve(window.YT); return; }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => reject(new Error('YouTube could not be reached'));
    document.head.appendChild(s);
  });
  return apiReady;
}

export class YouTubeSong {
  constructor(host, { id, offset = 0 }) {
    this.host = host;
    this.id = id;
    this.offset = offset;
    this.player = null;
    this.ready = false;
    this.state = -1;
    this.listeners = new Set();
  }

  async mount() {
    const YT = await loadApi();
    this.host.innerHTML = '<div></div>';
    await new Promise((resolve, reject) => {
      this.player = new YT.Player(this.host.firstChild, {
        videoId: this.id,
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, controls: 1 },
        events: {
          onReady: () => { this.ready = true; resolve(); },
          onStateChange: (e) => { this.state = e.data; this.listeners.forEach((fn) => fn(e.data)); },
          onError: (e) => { this.failed = e.data; this.listeners.forEach((fn) => fn('error', e.data)); reject(new Error(`YouTube error ${e.data}`)); },
        },
      });
    });
  }

  onState(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  get playing() { return this.state === 1; }          // YT.PlayerState.PLAYING
  get songTime() { return this.ready ? this.player.getCurrentTime() - this.offset : 0; }
  play() { if (this.ready) this.player.playVideo(); }
  pause() { if (this.ready) this.player.pauseVideo(); }
  seekSong(t) { if (this.ready) this.player.seekTo(Math.max(0, t + this.offset), true); }
  destroy() { try { if (this.player) this.player.destroy(); } catch (e) { /* gone */ } this.player = null; this.ready = false; this.host.innerHTML = ''; }
}
