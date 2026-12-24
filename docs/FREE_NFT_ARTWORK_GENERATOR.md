# Free NFT artwork generator

An organizer adds one photo of the artist. ChainPass turns it into ticket artwork, and every ticket sold gets its own version. There is no charge per image, per ticket or per event, because no paid service is used.

## Steps

1. The organizer uploads a photo, or pastes a link that opens an image.
2. A small AI model finds the person and cuts them out. It runs in the organizer's own browser.
3. The server places the artist in front of the chosen theme, with a glowing outline.
4. The organizer chooses a style: original, two-tone in the theme's colours, or pop art.
5. They see General, VIP and Platinum previews, then send the event for approval.
6. When a ticket is sold, the server draws that ticket.

| Part | Tool | Cost |
| --- | --- | --- |
| Cutting out the artist | MediaPipe Selfie Segmentation (Apache-2.0), served by ChainPass | None |
| Drawing | SVG templates and resvg on the server, saved as JPEG with jpeg-js | None |
| Theme scenes | Blender, on our own computer, once | None |
| Fonts | Manrope, Bebas Neue, Playfair Display, Noto Naskh Arabic (open licence) | None |

![Examples: one image, different themes, styles, types and tickets](images/artwork-examples.jpg)

The person in these examples is from the project's own illustration.

## Is this AI image generation?

Partly. AI separates the artist from the background. The backgrounds, light, patterns and lettering come from ChainPass's own scenes and drawing code. No model invents a new picture of the artist.

That is deliberate. Services that generate pictures charge for them or limit free use, are slow, and can produce a wrong face. An organizer who wants a generated picture can make one in any tool they like and upload it here.

## Themes

Twelve: Stage lights, Aurora, Sunrise, Mosaic, Pulse, Velvet, Mehfil, Nexus, Stadium, Comedy, Food street and Campus. Eight are 3D scenes: Stage lights, Aurora, Mehfil, Nexus, Stadium, Comedy, Food street and Campus. We built them in Blender with `scripts/scenes`, without outside models or photos, and saved the results in `server/backdrops`. The server does not need Blender. Sunrise, Mosaic, Pulse and Velvet are drawn by code. No stock pictures are used.

## What is the same and what differs

For an event with 100 tickets, all share the artist image, theme, names, date and venue. Each ticket has its own:

- Token ID, such as 1000124
- Ticket number within the event, such as 00124
- Serial, such as CP-RJTS-K19Y
- Coloured light, sparkles and a slightly different view of the scene
- Seal, a small emblem drawn from its serial
- Metadata

Buying ten tickets creates ten NFTs in one transaction, each with all of the above.

## Why serials never repeat

The serial looks random but is calculated from the token ID with steps that can be reversed. Two different token IDs therefore always give different serials. The contract never repeats a token ID. The colours and seal start from the serial, so a ticket always looks the same when drawn again.

A serial identifies a ticket. It is printed for everyone to see and does not open the gate.

## Which images work

- A clear photo from the waist up, with the artist larger than anyone else.
- JPEG, PNG and most other formats, at least 300 by 300 pixels.
- If no person is found, the whole image becomes the background.
- The cut-out was tested in Chrome on Windows. If it fails on an older phone, use a computer or turn it off.

Links must start with https and open an image of up to 3 MB. The server refuses links to web pages and to private network addresses. A link to an Instagram or Facebook post is a web page: save the photo and upload it.

## Permission

The organizer must confirm that they own the image or may use it, and the admin sees every design before approval. ChainPass does not search for or download pictures of artists by itself, and cannot check permission. The sample events for HAVI and Atif Aslam use drawn themes, not their photos.
