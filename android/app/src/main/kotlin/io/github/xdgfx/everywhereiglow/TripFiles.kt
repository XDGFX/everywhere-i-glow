package io.github.xdgfx.everywhereiglow

import java.io.File
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE

/** The map as files in [dir]: trips.json, previous.json from before the last change, and any that couldn't be read. */
class TripFiles(private val dir: File) {
    private fun file(slot: String) = File(dir, "$slot.json")

    @Synchronized
    fun read(slot: String): String? = file(slot).takeIf { it.exists() }?.readText()

    /** Written in full elsewhere first, so being killed part-way can't leave half a map. */
    @Synchronized
    fun write(text: String) {
        dir.mkdirs()
        val next = File(dir.parentFile, "trips.new")
        FileOutputStream(next).use {
            it.write(text.toByteArray())
            it.fd.sync()
        }
        if (file("trips").exists()) move(file("trips"), file("previous"))
        move(next, file("trips"))
    }

    @Synchronized
    fun setAside(slot: String) = move(file(slot), File(dir, "damaged-${System.currentTimeMillis()}-$slot.json"))

    private fun move(from: File, to: File) {
        Files.move(from.toPath(), to.toPath(), ATOMIC_MOVE)
    }
}
