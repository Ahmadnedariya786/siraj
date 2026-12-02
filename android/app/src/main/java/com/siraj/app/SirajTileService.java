package com.siraj.app;

import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import android.util.Log;

/**
 * Android Quick Settings Tile displaying the active Siraj edition's single-path monochrome icon.
 */
public class SirajTileService extends TileService {
    private static final String TAG = "SirajTileService";

    @Override
    public void onStartListening() {
        super.onStartListening();
        updateTileState();
    }

    @Override
    public void onTileAdded() {
        super.onTileAdded();
        updateTileState();
    }

    @Override
    public void onClick() {
        super.onClick();
        try {
            Intent launchIntent = new Intent(this, MainActivity.class);
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                PendingIntent pi = PendingIntent.getActivity(
                    this,
                    404,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                startActivityAndCollapse(pi);
            } else {
                startActivityAndCollapse(launchIntent);
            }
        } catch (Throwable t) {
            Log.w(TAG, "Failed to launch Siraj from QS Tile", t);
        }
    }

    private void updateTileState() {
        try {
            Tile tile = getQsTile();
            if (tile == null) return;
            tile.setIcon(Icon.createWithResource(this, SirajIconHelper.getQsTileIconRes(this)));
            tile.setLabel(getString(R.string.app_name));
            tile.setState(Tile.STATE_INACTIVE);
            tile.updateTile();
        } catch (Throwable t) {
            Log.w(TAG, "Failed to update QS tile", t);
        }
    }
}
