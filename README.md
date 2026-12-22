<img src="logos/nathan-hong.svg" alt="Nathan Hong" width="420">

My portfolio: **https://snoopryees.github.io/**

The first screen is my bedroom, at the scale of a toy. Press Play and you can run around it: every project is an attraction with a sign to switch on, and each one you light moves the evening on into night. Scroll instead and you get the ordinary page, one piece of cloth per project.

It is plain HTML, CSS and JavaScript, with no framework and no build step.

| Folder | What's in it |
| --- | --- |
| [`room/`](room/) | The 3D room, and [how it works](room/README.md) |
| [`toys/`](toys/) | The small demos on the page, one per project |
| [`play/`](play/) | Two older games running in the browser, and the Abalone engine |
| [`cloth/`](cloth/) | Fabric tiles and the script that weaves them |
| [`type/`](type/), [`logos/`](logos/) | The lettering and sticker logos, drawn in Python |

To run it, serve the folder and open http://localhost:8000:

```
python -m http.server
```

[Three.js](https://threejs.org) is under the MIT licence and M PLUS Rounded 1c under the SIL Open Font License. Credits for the art in Recoil Ascent are on its page.
