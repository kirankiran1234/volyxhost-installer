<?php
namespace Pterodactyl\Http\Controllers\Base;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Http\Controllers\Controller;
class OrbitPreferencesController extends Controller
{
    public function show(Request $request)
    {
        $stored = DB::table('settings')->where('key', 'volyxorbit::user::' . $request->user()->id)->value('value');
        return response()->json($stored ? json_decode($stored, true) : ['folders' => [], 'assignments' => [], 'collapsed' => false, 'columns' => 1]);
    }
    public function save(Request $request)
    {
        $data = $request->validate([
            'folders' => 'present|array|max:30', 'folders.*.id' => 'required|string|regex:/^[a-zA-Z0-9_-]{1,64}$/|distinct',
            'folders.*.name' => 'required|string|max:60', 'assignments' => 'present|array|max:500',
            'assignments.*.server' => 'required|string|regex:/^[a-f0-9-]{8,36}$/|distinct',
            'assignments.*.folder' => 'required|string|max:64', 'collapsed' => 'required|boolean', 'columns' => 'required|integer|in:1,2,3',
        ]);
        foreach ($data['assignments'] as $a) {
            if (!in_array($a['folder'], array_column($data['folders'], 'id'), true)) return response()->json(['message' => 'Choose an existing folder.'], 422);
        }
        DB::table('settings')->updateOrInsert(['key' => 'volyxorbit::user::' . $request->user()->id], ['value' => json_encode($data)]);
        return response()->json($data);
    }
}
