<?php

// Editorial defaults only. Item bodies, cover images, prices and activity counts stay module-owned.
return json_decode(file_get_contents(resource_path('content/homepage-growth.json')), true, flags: JSON_THROW_ON_ERROR);
