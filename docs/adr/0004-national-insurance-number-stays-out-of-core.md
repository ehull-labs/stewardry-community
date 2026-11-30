# National Insurance numbers stay out of core

A sole trader's National Insurance number is not stored on the organisation in core. Core's organisation details are readable by every app with `organization:read`, so a number stored there would reach apps that have no use for it, and it is sensitive personal data. An installed app that needs the number collects and stores it itself. Core's business type work ships without it.
