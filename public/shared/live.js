// SharedWorker: one live connection shared by every open overlay. Browsers allow only 6 connections
// per host, so one connection per OBS source would leave the later sources unable to load.
// After changing this file, raise ?v= in overlay.js: a running worker outlives a source refresh.
const TOPICS = ['state', 'battles', 'boards', 'history', 'spotify', 'analysis'];
const ports = new Set();
const last = new Map();
const es = new EventSource('/events'); // auto-reconnects
for (const topic of TOPICS) {
  es.addEventListener(topic, (e) => {
    last.set(topic, e.data);
    for (const p of ports) p.postMessage([topic, e.data]);
  });
}
self.onconnect = ({ ports: [port] }) => {
  ports.add(port);
  port.onmessage = () => ports.delete(port); // the page is closing
  for (const entry of last) port.postMessage(entry);
};
