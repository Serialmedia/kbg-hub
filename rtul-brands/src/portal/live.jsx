import { render } from 'preact';
import { App } from './app.jsx';
import { makeApi } from './api.js';
import { PHOTOS } from './photos.js';

render(<App api={makeApi(PHOTOS)} />, document.getElementById('portal'));
